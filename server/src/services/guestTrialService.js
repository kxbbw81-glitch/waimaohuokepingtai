// 免密访客体验：设备指纹绑定 + 额度管理 + IP 频次限制 + 黑名单拦截。
// 业务流程：前端生成 device_hash → POST /api/guest/init → 系统识别设备 → 恢复或创建体验账号。
import { db } from "../db.js";
import { randomInt } from "node:crypto";
import { userRepository } from "../repositories/userRepository.js";
import { id as genId, experienceCode } from "../utils/ids.js";
import { signUser } from "../middleware/auth.js";

const DEFAULT_QUOTA = 20;
const IP_RATE_LIMIT = 3;       // 同一 IP 24h 内最多创建设备数
const IP_RATE_WINDOW_H = 24;   // 小时

// 生成 8 位体验编号（XXXX-XXXX）
function generateGuestId() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const seg = () => Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
  return `${seg()}-${seg()}`;
}

function nowISO() { return new Date().toISOString(); }

export const guestTrialService = {
  // ===== 初始化 / 恢复体验会话 =====
  async init(deviceHash, ipAddress) {
    const hash = String(deviceHash || "").trim();
    if (!hash || hash.length < 8) throw Object.assign(new Error("device_hash 缺失或过短"), { status: 400 });

    // 1. 黑名单检查（device_hash）
    const blockedDevice = db.prepare("SELECT is_blocked FROM guest_trials WHERE device_hash = ?").get(hash);
    if (blockedDevice && blockedDevice.is_blocked) {
      throw Object.assign(new Error("该设备已被限制使用，请联系管理员"), { status: 403 });
    }

    // 2. 已有设备 → 恢复会话
    const existing = db.prepare("SELECT * FROM guest_trials WHERE device_hash = ?").get(hash);
    if (existing) {
      if (existing.is_blocked) throw Object.assign(new Error("该设备已被限制使用，请联系管理员"), { status: 403 });
      const user = userRepository.findById(existing.user_id);
      if (!user) throw Object.assign(new Error("体验账号数据异常"), { status: 500 });
      const token = signUser(user);
      // 更新 IP（设备可能换了网络）
      db.prepare("UPDATE guest_trials SET ip_address = ?, updated_at = ? WHERE id = ?").run(ipAddress, nowISO(), existing.id);
      return {
        token,
        guest_id: existing.guest_id,
        remaining_quota: existing.remaining_quota,
        total_quota: existing.total_quota,
        is_blocked: Boolean(existing.is_blocked),
        user: { id: user.id, role: user.role, plan: user.plan }
      };
    }

    // 3. 新设备 → IP 频次限制
    const windowStart = new Date(Date.now() - IP_RATE_WINDOW_H * 3600000).toISOString();
    const ipCount = db.prepare(
      "SELECT COUNT(*) AS c FROM guest_trials WHERE ip_address = ? AND created_at >= ?"
    ).get(ipAddress, windowStart).c;
    if (ipCount >= IP_RATE_LIMIT) {
      throw Object.assign(new Error(`请求过于频繁：同一 IP 在 ${IP_RATE_WINDOW_H} 小时内最多创建 ${IP_RATE_LIMIT} 个体验设备`), { status: 429 });
    }

    // 4. 创建体验账号（guest_trials + users）
    const guestId = generateGuestId();
    const userId = genId("usr");
    const expCode = experienceCode();
    const ts = nowISO();

    // 创建 users 记录（复用现有认证体系）
    db.prepare(`
      INSERT INTO users (id, email, password_hash, role, plan, guest_id, experience_code, allowance_total, allowance_used, created_at)
      VALUES (?, NULL, NULL, 'guest', 'explorer', ?, ?, ?, 0, ?)
    `).run(userId, guestId, expCode, DEFAULT_QUOTA, ts);

    // 创建 guest_trials 记录
    db.prepare(`
      INSERT INTO guest_trials (id, guest_id, device_hash, ip_address, remaining_quota, total_quota, is_blocked, user_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(genId("gt"), guestId, hash, ipAddress, DEFAULT_QUOTA, DEFAULT_QUOTA, userId, ts, ts);

    const user = userRepository.findById(userId);
    const token = signUser(user);

    return {
      token,
      guest_id: guestId,
      remaining_quota: DEFAULT_QUOTA,
      total_quota: DEFAULT_QUOTA,
      is_blocked: false,
      user: { id: userId, role: "guest", plan: "explorer" }
    };
  },

  // ===== 扣减额度 =====
  deductQuota(guestId) {
    const trial = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    if (!trial) throw Object.assign(new Error("体验账号不存在"), { status: 404 });
    if (trial.is_blocked) throw Object.assign(new Error("该设备已被限制使用"), { status: 403 });
    if (trial.remaining_quota <= 0) {
      throw Object.assign(new Error("体验额度已用完，请提供体验编号给管理员加量"), {
        status: 403, code: "QUOTA_EXHAUSTED",
        data: { guest_id: trial.guest_id, remaining_quota: 0 }
      });
    }
    db.prepare("UPDATE guest_trials SET remaining_quota = remaining_quota - 1, updated_at = ? WHERE id = ?")
      .run(nowISO(), trial.id);
    return { remaining_quota: trial.remaining_quota - 1 };
  },

  // ===== 管理员加量 / 拉黑 =====
  adminAddQuota(guestId, amount) {
    const trial = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    if (!trial) throw Object.assign(new Error("体验编号不存在"), { status: 404 });
    const add = Math.max(1, Math.min(9999, Number(amount) || 0));
    db.prepare("UPDATE guest_trials SET remaining_quota = remaining_quota + ?, total_quota = total_quota + ?, is_blocked = 0, updated_at = ? WHERE id = ?")
      .run(add, add, nowISO(), trial.id);
    const updated = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    return { guest_id: updated.guest_id, remaining_quota: updated.remaining_quota, total_quota: updated.total_quota };
  },

  adminBlock(guestId, blocked) {
    const trial = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    if (!trial) throw Object.assign(new Error("体验编号不存在"), { status: 404 });
    db.prepare("UPDATE guest_trials SET is_blocked = ?, updated_at = ? WHERE id = ?").run(blocked ? 1 : 0, nowISO(), trial.id);
    return { guest_id: trial.guest_id, is_blocked: blocked };
  },

  // ===== 查询（管理员用） =====
  listAll() {
    return db.prepare("SELECT * FROM guest_trials ORDER BY created_at DESC").all();
  }
};

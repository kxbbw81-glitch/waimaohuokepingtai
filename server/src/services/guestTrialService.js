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
      const quota = this.getQuota(user);
      const token = signUser(user);
      // 更新 IP（设备可能换了网络）
      db.prepare("UPDATE guest_trials SET ip_address = ?, updated_at = ? WHERE id = ?").run(ipAddress, nowISO(), existing.id);
      return {
        token,
        guest_id: existing.guest_id,
        remaining_quota: quota.remaining_quota,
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

  // 按已创建任务的目标客户数计量，兼容旧版误按任务次数扣减的历史记录。
  // 创建成功即占用名额；取消不返还，查看和导出已有结果不再扣量。
  getQuota(user) {
    if (user.role !== "guest" || user.account_type === "customer_admin") return null;
    const trial = user.guest_id
      ? db.prepare("SELECT * FROM guest_trials WHERE guest_id = ? AND user_id = ?").get(user.guest_id, user.id)
      : null;
    if (user.guest_id && !trial) throw Object.assign(new Error("体验账号不存在"), { status: 404 });
    const used = Number(db.prepare("SELECT COALESCE(SUM(CASE WHEN status IN ('failed','partial','interrupted') AND execution_mode='agent' THEN verified_count ELSE target_count END), 0) AS used FROM tasks WHERE user_id = ?").get(user.id).used);
    // 旧免密入口的 allowance_total 单位是组，每组对应 20 家。
    const total = trial ? trial.total_quota : user.allowance_total * DEFAULT_QUOTA;
    return {
      guest_id: trial?.guest_id || user.experience_code,
      remaining_quota: Math.max(0, total - used),
      total_quota: total,
      used_quota: used,
      is_blocked: Boolean(trial?.is_blocked),
      quota_unit: "customers",
      unlimited: user.access_mode === "licensed"
    };
  },

  assertQuota(user, count) {
    const quota = this.getQuota(user);
    if (!quota) return;
    if (quota.is_blocked) throw Object.assign(new Error("该设备已被限制使用"), { status: 403 });
    if (quota.unlimited) return;
    if (quota.remaining_quota < count) {
      const message = quota.remaining_quota === 0
        ? "客户线索体验额度已用完，请提供体验编号给管理员加量"
        : `剩余 ${quota.remaining_quota} 家客户名额，不足以创建 ${count} 家的任务`;
      throw Object.assign(new Error(message), {
        status: 403, code: "QUOTA_EXHAUSTED",
        data: { ...quota, requested_count: count }
      });
    }
  },

  syncQuota(user) {
    const quota = this.getQuota(user);
    if (user.guest_id && quota) {
      db.prepare("UPDATE guest_trials SET remaining_quota = ?, updated_at = ? WHERE user_id = ?")
        .run(quota.remaining_quota, nowISO(), user.id);
    }
    return quota;
  },

  // ===== 管理员加量 / 拉黑 =====
  adminAddQuota(guestId, amount) {
    const trial = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    if (!trial) throw Object.assign(new Error("体验编号不存在"), { status: 404 });
    const add = Math.max(1, Math.min(9999, Number(amount) || 0));
    const user = userRepository.findById(trial.user_id);
    const quota = this.getQuota(user);
    // 历史版本可能已经超用；加 20 家仍应真正获得 20 家可用名额。
    const total = Math.max(quota.total_quota, quota.used_quota) + add;
    db.prepare("UPDATE guest_trials SET remaining_quota = ?, total_quota = ?, is_blocked = 0, updated_at = ? WHERE id = ?")
      .run(total - quota.used_quota, total, nowISO(), trial.id);
    return this.getQuota(user);
  },

  adminBlock(guestId, blocked) {
    const trial = db.prepare("SELECT * FROM guest_trials WHERE guest_id = ?").get(guestId);
    if (!trial) throw Object.assign(new Error("体验编号不存在"), { status: 404 });
    db.prepare("UPDATE guest_trials SET is_blocked = ?, updated_at = ? WHERE id = ?").run(blocked ? 1 : 0, nowISO(), trial.id);
    return { guest_id: trial.guest_id, is_blocked: blocked };
  },

  // ===== 查询（管理员用） =====
  listAll() {
    return db.prepare("SELECT * FROM guest_trials ORDER BY created_at DESC").all()
      .map((trial) => ({ ...trial, ...this.getQuota(userRepository.findById(trial.user_id)) }));
  }
};

// 免密访客体验：初始化 / 扣额度 / 管理员操作
import { guestTrialService } from "../services/guestTrialService.js";
import { ok } from "../utils/respond.js";
import { z } from "zod";

const initSchema = z.object({
  device_hash: z.string().min(8, "device_hash 缺失").max(256)
});

const addQuotaSchema = z.object({
  guest_id: z.string().min(8).max(20),
  add_amount: z.coerce.number().int().min(1).max(9999)
});

const blockSchema = z.object({
  guest_id: z.string().min(8).max(20),
  blocked: z.boolean()
});

// 获取客户端真实 IP（支持反向代理）
function clientIp(req) {
  return req.headers["x-forwarded-for"]?.split(",")[0]?.trim()
    || req.headers["x-real-ip"]
    || req.socket?.remoteAddress
    || "0.0.0.0";
}

export const guestTrialController = {
  // POST /api/guest/init — 初始化或恢复体验会话
  async init(req, res, next) {
    try {
      const input = initSchema.parse(req.body);
      const ip = clientIp(req);
      const result = await guestTrialService.init(input.device_hash, ip);
      ok(res, result);
    } catch (err) { next(err); }
  },

  // POST /api/guest/deduct — 扣减额度（每次创建任务时调用）
  deduct(req, res, next) {
    try {
      const { guest_id } = req.body;
      if (!guest_id) return res.status(400).json({ code: 400, message: "guest_id 缺失", data: null });
      const result = guestTrialService.deductQuota(guest_id);
      ok(res, result);
    } catch (err) { next(err); }
  },

  // POST /api/admin/add-quota — 管理员加量
  addQuota(req, res, next) {
    try {
      const input = addQuotaSchema.parse(req.body);
      const result = guestTrialService.adminAddQuota(input.guest_id, input.add_amount);
      ok(res, result);
    } catch (err) { next(err); }
  },

  // POST /api/admin/block-guest — 管理员拉黑/解封
  blockGuest(req, res, next) {
    try {
      const input = blockSchema.parse(req.body);
      const result = guestTrialService.adminBlock(input.guest_id, input.blocked);
      ok(res, result);
    } catch (err) { next(err); }
  },

  // GET /api/admin/guest-trials — 管理员查看所有体验记录
  listAll(req, res) {
    ok(res, { trials: guestTrialService.listAll() });
  }
};

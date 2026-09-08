import { ZodError } from "zod";
import { fail } from "../utils/respond.js";

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    return fail(res, 400, err.errors[0]?.message || "参数校验失败", 400);
  }
  if (err.code === "UPGRADE_REQUIRED") {
    return fail(res, err.status || 403, err.message || "请升级套餐后使用", "UPGRADE_REQUIRED", err.data || null);
  }
  if (err.code === "QUOTA_EXHAUSTED") {
    return fail(res, err.status || 403, err.message || "体验额度已用完", "QUOTA_EXHAUSTED", err.data || null);
  }
  if (String(err.code || "").startsWith("LICENSE_") || ["AGENT_NOT_CONFIGURED", "SEND_UNCERTAIN", "AI_UNAVAILABLE"].includes(err.code)) {
    return fail(res, err.status || 503, err.message, err.code, err.data || null);
  }
  // 未预期错误仅记录服务端，不向客户返回数据库结构或内部路径。
  if (!err.status) console.error("[request-error]", err.message);
  return fail(res, err.status || 500, err.status ? err.message : "服务器处理失败，请联系管理员", err.status || 500, err.data || null);
}

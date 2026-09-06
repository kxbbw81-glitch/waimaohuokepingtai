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
  return fail(res, err.status || 500, err.message || "服务器错误", err.status || 500);
}

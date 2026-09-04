import { ZodError } from "zod";
import { fail } from "../utils/respond.js";

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    return fail(res, 400, err.errors[0]?.message || "参数校验失败", 400);
  }
  return fail(res, err.status || 500, err.message || "服务器错误", err.status || 500);
}

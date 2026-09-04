import jwt from "jsonwebtoken";
import { fail } from "../utils/respond.js";

const secret = process.env.JWT_SECRET || "dev-secret-useailiu-clone";

export function signUser(user) {
  return jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: "7d" });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return fail(res, 401, "请先登录", 401);
  try {
    req.auth = jwt.verify(token, secret);
    return next();
  } catch {
    return fail(res, 401, "登录状态已失效", 401);
  }
}

export function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") return fail(res, 403, "需要管理员权限", 403);
  return next();
}

import { randomUUID } from "node:crypto";
import { db } from "../db.js";
import { fail } from "../utils/respond.js";
import { licenseService } from "../services/licenseService.js";

const attempts = new Map();
export function loginLimit(req, res, next) {
  const now = Date.now(), key = req.ip || "unknown";
  for (const [id, item] of attempts) if (item.until <= now) attempts.delete(id);
  const item = attempts.get(key) || { count: 0, until: now + 15 * 60_000 };
  if (item.count >= 20) return fail(res, 429, "登录尝试过多，请 15 分钟后重试", 429);
  item.count++;
  attempts.set(key, item);
  next();
}

export function cloudOnly(req, res, next) {
  if (licenseService.deploymentMode() === "customer") return fail(res, 403, "客户安装只开放正式账号登录", 403);
  next();
}

// 不记录请求正文，避免密码、授权码、邮箱凭据进入审计日志。
export function auditOperations(req, res, next) {
  const watched = /^\/(admin|license|auth\/(customer|admin))/.test(req.path);
  if (watched && req.method !== "GET") {
    res.once("finish", () => {
      try {
        db.prepare(`INSERT INTO admin_audit_logs (id,actor_id,actor_role,action,method,path,status_code,ip_address,created_at)
          VALUES (?,?,?,?,?,?,?,?,?)`).run(randomUUID(), req.auth?.id || "anonymous", req.auth?.accountType || req.auth?.role || "anonymous",
            `${req.method} ${req.path}`.slice(0, 240), req.method, req.path.slice(0, 240), res.statusCode, req.ip || "", new Date().toISOString());
      } catch (error) { console.error("[audit-write-failed]", error.message); }
    });
  }
  next();
}

import jwt from "jsonwebtoken";
import { fail } from "../utils/respond.js";
import { userRepository } from "../repositories/userRepository.js";
import { hasFeature, requiredPlanFor, FEATURES } from "../services/planService.js";

const secret = process.env.JWT_SECRET || "dev-secret-useailiu-clone";

export function signUser(user) {
  return jwt.sign({ id: user.id, role: user.role }, secret, { expiresIn: "7d" });
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return fail(res, 401, "请先登录", 401);
  try {
    const claims = jwt.verify(token, secret);
    const user = userRepository.findById(claims.id);
    if (!user) return fail(res, 401, "登录状态已失效", 401);
    req.auth = { id: user.id, role: user.role };
    return next();
  } catch {
    return fail(res, 401, "登录状态已失效", 401);
  }
}

export function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") return fail(res, 403, "需要管理员权限", 403);
  return next();
}

// 唯一硬门禁：按 FEATURES 表判档，无权返回结构化升级错误，前端凭 code 弹升级引导。
export function requireCapability(featureKey) {
  const required = requiredPlanFor(featureKey);
  return (req, res, next) => {
    const user = userRepository.findById(req.auth?.id);
    if (!user) return fail(res, 401, "登录状态已失效", 401);
    req.user = user;
    if (hasFeature(user, featureKey)) return next();
    return fail(res, 403, `${required.name}功能：${FEATURES[featureKey]?.label || required.tagline}，请升级套餐后使用`, "UPGRADE_REQUIRED", {
      feature: featureKey,
      requiredPlan: required.key,
      requiredPlanName: required.name,
      requiredPlanPrice: required.price,
      currentPlan: user.plan
    });
  };
}

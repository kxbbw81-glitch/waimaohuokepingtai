import { sign, verify, createPrivateKey, createPublicKey } from "node:crypto";

const PLAN_KEYS = new Set(["explorer", "growth", "conversion"]);
const CODE_PREFIX = "SAI1.";

function iso(value, field, nullable = false) {
  if (nullable && (value === null || value === "" || value === undefined)) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw Object.assign(new Error(`${field} 不是有效日期`), { status: 400 });
  return date.toISOString();
}

// 固定字段与顺序是签名协议的一部分，签发端和本地验证端必须一致。
export function normalizeLicensePayload(input) {
  const payload = {
    version: 1,
    licenseId: String(input?.licenseId || "").trim(),
    customerCode: String(input?.customerCode || "").trim().toUpperCase(),
    customerName: String(input?.customerName || "").trim(),
    plan: String(input?.plan || "").trim(),
    machineCode: String(input?.machineCode || "").trim().toUpperCase(),
    issuedAt: iso(input?.issuedAt, "issuedAt"),
    notBefore: iso(input?.notBefore || input?.issuedAt, "notBefore"),
    expiresAt: iso(input?.expiresAt, "expiresAt", true)
  };
  if (!payload.licenseId || !payload.customerCode || !payload.customerName) throw Object.assign(new Error("授权编号、客户编号和客户名称不能为空"), { status: 400 });
  if (!PLAN_KEYS.has(payload.plan)) throw Object.assign(new Error("授权套餐无效"), { status: 400 });
  if (!/^MCH-[A-Z0-9-]{16,64}$/.test(payload.machineCode)) throw Object.assign(new Error("机器码格式无效"), { status: 400 });
  if (payload.expiresAt && payload.expiresAt <= payload.notBefore) throw Object.assign(new Error("授权到期时间必须晚于生效时间"), { status: 400 });
  return payload;
}

export function canonicalLicensePayload(payload) {
  return JSON.stringify(normalizeLicensePayload(payload));
}

export function createLicenseDocument(payload, privateKey) {
  if (!privateKey) throw Object.assign(new Error("云端签名私钥未配置"), { status: 503, code: "LICENSE_ISSUER_NOT_CONFIGURED" });
  if (createPrivateKey(privateKey).asymmetricKeyType !== "ed25519") throw Object.assign(new Error("签名私钥必须为 Ed25519"), { status: 503, code: "LICENSE_ISSUER_NOT_CONFIGURED" });
  const normalized = normalizeLicensePayload(payload);
  const signature = sign(null, Buffer.from(JSON.stringify(normalized)), privateKey).toString("base64");
  return { algorithm: "Ed25519", payload: normalized, signature };
}

export function verifyLicenseDocument(document, publicKey) {
  if (!document || document.algorithm !== "Ed25519" || document.payload?.version !== 1 || !document.signature) return { valid: false, reason: "invalid_format" };
  if (!publicKey) return { valid: false, reason: "public_key_missing" };
  try {
    if (createPublicKey(publicKey).asymmetricKeyType !== "ed25519") return { valid: false, reason: "invalid_signature" };
    const payload = normalizeLicensePayload(document.payload);
    const valid = verify(null, Buffer.from(JSON.stringify(payload)), publicKey, Buffer.from(document.signature, "base64"));
    return valid ? { valid: true, payload } : { valid: false, reason: "invalid_signature" };
  } catch (error) {
    return { valid: false, reason: "invalid_format", detail: error.message };
  }
}

export function encodeActivationCode(document) {
  return CODE_PREFIX + Buffer.from(JSON.stringify(document)).toString("base64url");
}

export function decodeActivationCode(value) {
  const code = String(value || "").trim();
  if (!code.startsWith(CODE_PREFIX)) throw Object.assign(new Error("激活码格式无效"), { status: 400, code: "LICENSE_CODE_INVALID" });
  try {
    return JSON.parse(Buffer.from(code.slice(CODE_PREFIX.length), "base64url").toString("utf8"));
  } catch {
    throw Object.assign(new Error("激活码无法解析"), { status: 400, code: "LICENSE_CODE_INVALID" });
  }
}

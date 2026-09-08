import { randomUUID, createPublicKey } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../db.js";
import { licenseRepository } from "../repositories/licenseRepository.js";
import { machineCode } from "./machineIdentity.js";
import { createLicenseDocument, decodeActivationCode, encodeActivationCode, verifyLicenseDocument } from "./licenseCrypto.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configDir = path.resolve(__dirname, "../../config");
// 客户交付包固定为客户运行态，不能通过误改 DEPLOYMENT_MODE 开启平台后台。
const customerBuild = fs.existsSync(path.resolve(__dirname, "../../customer-runtime.json"));

function deploymentMode() {
  return customerBuild || process.env.DEPLOYMENT_MODE === "customer" ? "customer" : "cloud";
}

function keyFromEnvOrFile(valueName, pathName, fallback = "") {
  const inline = process.env[valueName];
  if (inline) return inline.replaceAll("\\n", "\n");
  const file = process.env[pathName] || fallback;
  try { return file && fs.readFileSync(path.resolve(file), "utf8"); } catch { return ""; }
}

function publicKey() {
  return keyFromEnvOrFile("LICENSE_PUBLIC_KEY", "LICENSE_PUBLIC_KEY_PATH", path.join(configDir, "license-public.pem"));
}

function privateKey() {
  return keyFromEnvOrFile("LICENSE_SIGNING_PRIVATE_KEY", "LICENSE_SIGNING_PRIVATE_KEY_PATH");
}

function licensePath() {
  return path.resolve(process.env.LICENSE_FILE || path.join(configDir, "license.json"));
}

function readInstalledDocument() {
  try { return JSON.parse(fs.readFileSync(licensePath(), "utf8")); } catch { return null; }
}

function runtimeStatus(document = readInstalledDocument()) {
  const localMachineCode = machineCode();
  if (!document) return { valid: false, status: "not_installed", machineCode: localMachineCode };
  const checked = verifyLicenseDocument(document, publicKey());
  if (!checked.valid) return { valid: false, status: checked.reason, machineCode: localMachineCode, detail: checked.detail || "" };
  const payload = checked.payload;
  const now = new Date().toISOString();
  if (payload.machineCode !== localMachineCode) return { valid: false, status: "machine_mismatch", machineCode: localMachineCode, license: payload };
  if (payload.notBefore > now) return { valid: false, status: "not_yet_valid", machineCode: localMachineCode, license: payload };
  if (payload.expiresAt && payload.expiresAt <= now) return { valid: false, status: "expired", machineCode: localMachineCode, license: payload };
  return { valid: true, status: "valid", machineCode: localMachineCode, license: payload };
}

function licenseError(status) {
  const messages = {
    not_installed: "本机尚未安装正式授权，请输入激活码或导入 license.json",
    public_key_missing: "本机缺少授权公钥，请联系平台方重新安装",
    invalid_signature: "授权签名无效，文件可能已被修改",
    invalid_format: "授权文件格式无效",
    machine_mismatch: "授权与本机不匹配，请向平台方提供当前机器码重新签发",
    not_yet_valid: "授权尚未生效",
    expired: "授权已到期，请联系平台方续期",
    customer_mismatch: "授权客户与本机账号不一致，请联系平台方核对"
  };
  return Object.assign(new Error(messages[status] || "授权验证失败"), {
    status: 403,
    code: status === "expired" ? "LICENSE_EXPIRED" : "LICENSE_REQUIRED",
    data: { licenseStatus: status, machineCode: machineCode() }
  });
}

function mustValidateUser(user) {
  if (!user) return false;
  return deploymentMode() === "customer" || user.account_type === "customer_admin";
}

function writeInstalledDocument(document) {
  const target = licensePath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const temp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(document, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temp, target);
}

function customerCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = "LIC-" + Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  } while (db.prepare("SELECT 1 FROM license_customers WHERE customer_code=?").get(code));
  return code;
}

export const licenseService = {
  deploymentMode,
  machineCode,
  status() {
    const status = runtimeStatus();
    return { ...status, deploymentMode: deploymentMode(), issuerConfigured: Boolean(privateKey()), publicKeyConfigured: Boolean(publicKey()) };
  },
  applyEntitlements(user) {
    if (!mustValidateUser(user)) return user;
    // 客户部署不承认数据库里的平台管理员角色，套餐只取签名文件。
    user = { ...user, role: "guest" };
    const status = runtimeStatus();
    if (!status.valid) return { ...user, plan: "explorer", access_mode: "trial", license_status: status.status };
    if (user.account_type !== "customer_admin" || user.license_subject !== status.license.customerCode) {
      return { ...user, plan: "explorer", access_mode: "trial", license_status: "customer_mismatch" };
    }
    return { ...user, plan: status.license.plan, access_mode: "licensed", license_status: "valid", license_payload: status.license };
  },
  assertUser(user) {
    if (!mustValidateUser(user)) return user;
    const status = runtimeStatus();
    if (!status.valid) throw licenseError(status.status);
    if (user.account_type !== "customer_admin" || user.license_subject !== status.license.customerCode) {
      throw licenseError("customer_mismatch");
    }
    return this.applyEntitlements(user);
  },
  install(document) {
    const status = runtimeStatus(document);
    if (!status.valid) {
      licenseRepository.activation(status.license || document?.payload, status.status, status.detail || "");
      throw licenseError(status.status);
    }
    const owner = db.prepare("SELECT license_subject FROM users WHERE account_type='customer_admin' LIMIT 1").get();
    if (owner?.license_subject && owner.license_subject !== status.license.customerCode) {
      licenseRepository.activation(status.license, "customer_mismatch");
      throw licenseError("customer_mismatch");
    }
    writeInstalledDocument(document);
    licenseRepository.activation(status.license, "activated", "signed_license_installed");
    return this.status();
  },
  installActivationCode(code) {
    return this.install(decodeActivationCode(code));
  },
  createCloudCustomer(adminId, input) {
    return licenseRepository.createCustomer(adminId, { ...input, customerCode: customerCode() });
  },
  listCloudCustomers() {
    return licenseRepository.listCustomers();
  },
  listIssuances(customerId = "") {
    return licenseRepository.listIssuances(customerId);
  },
  issue(adminId, customerId, input) {
    if (deploymentMode() === "customer") throw Object.assign(new Error("客户安装不能签发授权"), { status: 403 });
    const customer = licenseRepository.findCustomer(customerId);
    if (!customer || customer.status !== "active") throw Object.assign(new Error("授权客户不存在或已停用"), { status: 404 });
    const now = new Date().toISOString();
    const document = createLicenseDocument({
      licenseId: `LIC-${randomUUID()}`,
      customerCode: customer.customer_code,
      customerName: customer.name,
      plan: input.plan,
      machineCode: input.machineCode,
      issuedAt: now,
      notBefore: input.notBefore || now,
      expiresAt: input.expiresAt || null
    }, privateKey());
    const activationCode = encodeActivationCode(document);
    const issuance = licenseRepository.createIssuance(adminId, customerId, document, activationCode);
    return { issuance, document, activationCode };
  },
  exportPublicKey() {
    const key = publicKey() || (privateKey() ? createPublicKey(privateKey()).export({ type: "spki", format: "pem" }) : "");
    return String(key || "");
  }
};

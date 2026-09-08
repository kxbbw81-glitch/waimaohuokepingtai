import { z } from "zod";
import { db } from "../db.js";
import { ok } from "../utils/respond.js";
import { licenseService } from "../services/licenseService.js";
import { authService } from "../services/authService.js";

export const passwordSchema = z.string().min(12, "密码至少 12 位").max(72, "密码最多 72 字符").refine(value => Buffer.byteLength(value) <= 72, "密码最多 72 字节");
const credentials = z.object({ email: z.string().email().max(254), password: z.string().min(1).max(72) });
const wrapped = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res)).catch(next);

export const licenseController = {
  bootstrap: wrapped((req, res) => ok(res, { deploymentMode: licenseService.deploymentMode() })),
  login: wrapped(async (req, res) => { const value = credentials.parse(req.body); ok(res, await authService.loginCustomer(value.email, value.password)); }),
  password: wrapped(async (req, res) => {
    const value = z.object({ currentPassword: z.string().max(72), password: passwordSchema }).parse(req.body);
    ok(res, await authService.changeCustomerPassword(req.auth.id, value.currentPassword, value.password));
  }),
  status: wrapped((req, res) => ok(res, licenseService.status())),
  install: wrapped((req, res) => {
    const input = z.object({ document: z.object({}).passthrough().optional(), activationCode: z.string().max(16000).optional() })
      .refine(v => Boolean(v.document) !== Boolean(v.activationCode), "请选择授权文件或激活码").parse(req.body);
    ok(res, input.document ? licenseService.install(input.document) : licenseService.installActivationCode(input.activationCode));
  }),
  customers: wrapped((req, res) => ok(res, licenseService.listCloudCustomers())),
  createCustomer: wrapped((req, res) => ok(res, licenseService.createCloudCustomer(req.auth.id, z.object({
    name: z.string().trim().min(1).max(120), email: z.string().email().max(254), phone: z.string().max(80).optional(), note: z.string().max(1000).optional()
  }).parse(req.body)))),
  issue: wrapped((req, res) => ok(res, licenseService.issue(req.auth.id, req.params.id, z.object({
    plan: z.enum(["explorer", "growth", "conversion"]), machineCode: z.string().max(80),
    expiresAt: z.string().datetime().nullable(), notBefore: z.string().datetime().optional()
  }).parse(req.body)))),
  issuances: wrapped((req, res) => ok(res, licenseService.listIssuances(String(req.query.customerId || "")))),
  logs: wrapped((req, res) => {
    // 客户端只能看到自身操作和本机授权事件；平台端可查询全局审计。
    const platform = licenseService.deploymentMode() === "cloud" && req.auth.role === "admin";
    ok(res, { operations: platform
      ? db.prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 200").all()
      : db.prepare("SELECT * FROM admin_audit_logs WHERE actor_id=? ORDER BY created_at DESC LIMIT 200").all(req.auth.id),
      activations: db.prepare("SELECT * FROM license_activation_events ORDER BY created_at DESC LIMIT 200").all() });
  })
};

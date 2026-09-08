import test, { after } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import express from "express";
import bcrypt from "bcryptjs";

// 所有授权和密码均为临时测试数据，不访问真实客户安装或签名私钥。
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "trade-commercial-"));
const keys = generateKeyPairSync("ed25519", { publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
process.env.DATABASE_PATH = ":memory:";
process.env.ACQUISITION_SKILLS_DIR = path.join(temp, "skills");
process.env.DEPLOYMENT_MODE = "customer";
process.env.LICENSE_FILE = path.join(temp, "license.json");
process.env.LICENSE_PUBLIC_KEY = keys.publicKey;
const { db, initDatabase } = await import("../src/db.js"); initDatabase();
const { userRepository } = await import("../src/repositories/userRepository.js");
const { licenseService } = await import("../src/services/licenseService.js");
const { createLicenseDocument, verifyLicenseDocument } = await import("../src/services/licenseCrypto.js");
const { signUser } = await import("../src/middleware/auth.js");
const { router } = await import("../src/routes.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const customer = userRepository.create({ id: "customer-one", email: "buyer@test.invalid", passwordHash: await bcrypt.hash("Test-password-123", 10),
  role: "guest", plan: "conversion", accountType: "customer_admin", licenseSubject: "LIC-TEST", experienceCode: "CUSTOMER-TEST", allowanceTotal: 0, allowanceUsed: 0, createdAt: new Date().toISOString() });
let token = signUser(customer);
const app = express(); app.use(express.json()); app.use("/api", router); app.use(errorHandler);
const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
const document = (overrides = {}) => createLicenseDocument({ licenseId: "LIC-TEST-ONE", customerCode: "LIC-TEST", customerName: "Test buyer", plan: "explorer",
  machineCode: licenseService.machineCode(), issuedAt: "2020-01-01T00:00:00.000Z", notBefore: "2020-01-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z", ...overrides }, keys.privateKey);
async function api(route, body, auth = token, method = body ? "POST" : "GET") {
  const res = await fetch(base + route, { method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, ...await res.json() };
}
after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); fs.rmSync(temp, { recursive: true, force: true }); });

test("formal login works without license; guest and platform logins are closed locally", async () => {
  assert.equal((await api("/auth/customer/login", { email: customer.email, password: "wrong" }, "")).status, 401);
  const result = await api("/auth/customer/login", { email: customer.email, password: "Test-password-123" }, "");
  assert.equal(result.status, 200); token = result.data.token;
  assert.equal(result.data.user.accountType, "customer_admin");
  assert.equal((await api("/guest/init", { device_hash: "test-device" }, "")).status, 403);
  assert.equal((await api("/auth/admin/login", { email: customer.email, password: "Test-password-123" }, "")).status, 403);
  assert.equal((await api("/session")).status, 200);
  assert.equal((await api("/session")).data.guestTrial, null);
  assert.equal((await api("/tasks", {})).code, "LICENSE_REQUIRED");
});
test("signed activation enables purchased plan; customer cannot access any platform administration", async () => {
  assert.equal((await api("/license/install", { document: document() })).status, 200);
  assert.equal((await api("/session")).data.user.plan.key, "explorer");
  for (const route of ["/admin/overview", "/admin/finance", "/admin/licenses/customers", "/admin/audit-logs"]) assert.equal((await api(route)).status, 403);
  assert.equal((await api("/exports/excel")).code, "UPGRADE_REQUIRED");
  assert.equal((await api("/admin/users/customer-one/plan", { plan: "conversion" }, token, "PUT")).status, 403);
});
test("SQLite role and plan tampering cannot elevate local license or platform permissions", async () => {
  db.prepare("UPDATE users SET role='admin',plan='conversion',access_mode='licensed' WHERE id=?").run(customer.id);
  const result = await api("/session");
  assert.equal(result.data.user.role, "guest"); assert.equal(result.data.user.plan.key, "explorer");
  assert.equal((await api("/admin/overview")).status, 403);
  assert.equal((await api("/research/deep", {})).code, "UPGRADE_REQUIRED");
  db.prepare("UPDATE users SET role='guest' WHERE id=?").run(customer.id);
});
test("tamper, wrong machine, wrong customer, unsupported version and expired imports preserve valid file", async () => {
  const original = fs.readFileSync(process.env.LICENSE_FILE, "utf8");
  const tampered = document(); tampered.payload.plan = "conversion";
  const unsupported = document(); unsupported.payload.version = 2;
  for (const value of [tampered, unsupported, document({ machineCode: "MCH-AAAAAAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD" }), document({ customerCode: "LIC-OTHER" }), document({ expiresAt: "2021-01-01T00:00:00.000Z" }), document({ notBefore: "2090-01-01T00:00:00.000Z" })]) {
    assert.equal((await api("/license/install", { document: value })).status, 403);
    assert.equal(fs.readFileSync(process.env.LICENSE_FILE, "utf8"), original);
  }
  assert.equal(verifyLicenseDocument(document(), generateKeyPairSync("ed25519").publicKey).valid, false);
});
test("runtime expiry rejects work and retains renewal entry; background task cannot bypass", async () => {
  fs.writeFileSync(process.env.LICENSE_FILE, JSON.stringify(document({ expiresAt: "2021-01-01T00:00:00.000Z" })));
  assert.equal((await api("/workbench")).code, "LICENSE_EXPIRED");
  assert.equal((await api("/license/status")).data.status, "expired");
  const { taskService } = await import("../src/services/taskService.js");
  assert.throws(() => taskService.createTask({ id: customer.id, role: "guest" }, { targetCount: 20 }), /到期/);
  assert.equal((await api("/license/install", { document: document({ plan: "growth" }) })).status, 200);
  assert.equal((await api("/session")).data.user.plan.key, "growth");
});
test("password change invalidates all previous tokens; audit contains no password or signature", async () => {
  assert.equal((await api("/auth/customer/password", { currentPassword: "Test-password-123", password: "short" })).status, 400);
  assert.equal((await api("/auth/customer/password", { currentPassword: "Test-password-123", password: "Updated-password-456" })).status, 200);
  assert.equal((await api("/session")).status, 401);
  const login = await api("/auth/customer/login", { email: customer.email, password: "Updated-password-456" }, ""); token = login.data.token;
  const logs = await api("/license/logs"); assert.ok(logs.data.operations.length);
  assert.ok(!JSON.stringify(logs).includes("Updated-password-456"));
  assert.ok(!JSON.stringify(logs).includes(document().signature));
});
test("cloud issuance requires platform admin and records signed license independently of plan table", async () => {
  process.env.DEPLOYMENT_MODE = "cloud"; process.env.LICENSE_SIGNING_PRIVATE_KEY = keys.privateKey;
  try {
    const admin = userRepository.create({ id: "platform-one", email: null, role: "admin", passwordHash: null, experienceCode: "PLATFORM", allowanceTotal: 0, allowanceUsed: 0, createdAt: new Date().toISOString() });
    const auth = signUser(admin);
    const created = await api("/admin/licenses/customers", { name: "Licensed client", email: "client@test.invalid" }, auth);
    assert.equal(created.status, 200);
    const issued = await api(`/admin/licenses/customers/${created.data.id}/issue`, { plan: "growth", machineCode: licenseService.machineCode(), expiresAt: null }, auth);
    assert.equal(issued.status, 200); assert.equal(verifyLicenseDocument(issued.data.document, keys.publicKey).valid, true);
    assert.equal((await api("/admin/licenses/issuances", null, auth)).data.length, 1);
  } finally { process.env.DEPLOYMENT_MODE = "customer"; delete process.env.LICENSE_SIGNING_PRIVATE_KEY; }
});
test("customer delivery tool installs, encrypts backup, refuses wrong password and restores with token rotation", () => {
  const directory = path.join(temp, "installation"), publicKey = path.join(temp, "public.pem"); fs.writeFileSync(publicKey, keys.publicKey);
  const tool = fileURLToPath(new URL("../tools/delivery.mjs", import.meta.url));
  const run = (args, extra = {}) => spawnSync(process.execPath, [tool, ...args, "--data", directory], { encoding: "utf8", env: { ...process.env, CUSTOMER_PASSWORD: "Local-test-password-123", BACKUP_PASSWORD: "Backup-test-password-456", ...extra } });
  const installed = run(["install", "--email", "local@test.invalid", "--customer", "LIC-TEST", "--public-key", publicKey]);
  assert.equal(installed.status, 0, installed.stderr); assert.ok(installed.stdout.includes("MCH-"));
  const originalEnv = fs.readFileSync(path.join(directory, "app.env"), "utf8");
  const backup = path.join(temp, "sample.tradebackup");
  assert.equal(run(["backup", "--output", backup]).status, 0);
  assert.ok(!fs.readFileSync(backup).includes(Buffer.from("local@test.invalid")));
  const bad = run(["restore", "--input", backup, "--confirm"], { BACKUP_PASSWORD: "wrong-backup-password" }); assert.notEqual(bad.status, 0);
  assert.equal(fs.readFileSync(path.join(directory, "app.env"), "utf8"), originalEnv);
  const restored = run(["restore", "--input", backup, "--confirm"]); assert.equal(restored.status, 0, restored.stderr);
  assert.notEqual(fs.readFileSync(path.join(directory, "app.env"), "utf8"), originalEnv);
  assert.equal(run(["reset-password"]).status, 0);
  assert.notEqual(run(["install", "--email", "local@test.invalid", "--customer", "LIC-TEST", "--public-key", publicKey]).status, 0);
});

import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";

// 管理与财务测试仅使用内存数据库，不写入真实账户或收款数据。
const temp = mkdtempSync(path.join(tmpdir(), "trade-admin-test-"));
process.env.DATABASE_PATH = ":memory:";
process.env.ACQUISITION_SKILLS_DIR = temp;
const { db, initDatabase } = await import("../src/db.js");
initDatabase();
const { router } = await import("../src/routes.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const { guestTrialService } = await import("../src/services/guestTrialService.js");
const { userRepository } = await import("../src/repositories/userRepository.js");
const { signUser } = await import("../src/middleware/auth.js");
const { adminFinanceService } = await import("../src/services/adminFinanceService.js");
const { adminService } = await import("../src/services/adminService.js");
const admin = userRepository.create({ id: "test-admin", email: null, passwordHash: null, role: "admin", plan: "conversion", experienceCode: "TEST-ADMIN", allowanceTotal: 0, allowanceUsed: 0, createdAt: new Date().toISOString() });
const token = signUser(admin);
const app = express(); app.use(express.json()); app.use("/api", router); app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
async function api(route, body, auth = token, method = body ? "POST" : "GET") {
  const response = await fetch(base + route, { method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: response.status, ...(await response.json()) };
}
async function guest() { const key = randomUUID(); return guestTrialService.init(key, key); }
after(async () => { await new Promise((resolve) => server.close(resolve)); db.close(); rmSync(temp, { recursive: true, force: true }); });

test("admin-only finance and trial authorization reject guests and anonymous calls", async () => {
  const user = await guest();
  for (const route of ["/admin/finance", "/admin/overview"]) {
    assert.equal((await api(route, null, "")).status, 401);
    assert.equal((await api(route, null, user.token)).status, 403);
  }
  for (const route of [`/admin/users/${user.user.id}/trial-quota`, "/admin/finance/receipts", "/admin/finance/receipts/test/void"]) {
    assert.equal((await api(route, {}, user.token)).status, 403);
  }
});

test("granting one experience adds 20 customers, updates session, and retries do not double grant", async () => {
  const user = await guest();
  const body = { requestId: randomUUID(), groups: 1 };
  const route = `/admin/users/${user.user.id}/trial-quota`;
  const first = await api(route, body);
  assert.equal(first.status, 200); assert.equal(first.data.trial.remaining_quota, 40);
  assert.equal((await api(route, body)).data.trial.remaining_quota, 40);
  assert.equal((await api(route, { ...body, groups: 2 })).status, 409);
  assert.equal((await api("/session", null, user.token)).data.guestTrial.remaining_quota, 40);
  const overview = (await api("/admin/overview")).data;
  assert.equal(overview.users.find((u) => u.id === user.user.id).trial.guest_id, user.guest_id);
  assert.deepEqual(overview.plans.map((plan) => plan.price), [299, 599, 999]);
});

test("legacy users keep their experience code when receiving additional trials", async () => {
  const legacy = userRepository.create({ id: randomUUID(), email: null, passwordHash: null, role: "guest", plan: "explorer", experienceCode: `TR-${randomUUID()}`, allowanceTotal: 1, allowanceUsed: 0, createdAt: new Date().toISOString() });
  const response = await api(`/admin/users/${legacy.id}/trial-quota`, { requestId: randomUUID(), groups: 2 });
  assert.equal(response.status, 200); assert.equal(response.data.trial.remaining_quota, 60);
  assert.equal(response.data.trial.guest_id, legacy.experience_code);
});

test("quota validation and audit failure cannot change the balance", async () => {
  const user = await guest();
  for (const groups of [0, -1, 1.5, 101]) assert.equal((await api(`/admin/users/${user.user.id}/trial-quota`, { requestId: randomUUID(), groups })).status, 400);
  assert.equal((await api(`/admin/users/${admin.id}/trial-quota`, { requestId: randomUUID(), groups: 1 })).status, 400);
  db.exec("CREATE TEMP TRIGGER fail_quota_audit BEFORE INSERT ON trial_quota_adjustments BEGIN SELECT RAISE(ABORT, 'audit failed'); END");
  try {
    assert.throws(() => adminService.addTrialGroups(admin.id, user.user.id, { requestId: randomUUID(), groups: 1 }), /audit failed/);
    assert.equal(guestTrialService.getQuota(userRepository.findById(user.user.id)).remaining_quota, 20);
  } finally { db.exec("DROP TRIGGER fail_quota_audit"); }
});

test("free trials and plan changes do not create revenue", async () => {
  const user = await guest();
  await api(`/admin/users/${user.user.id}/plan`, { plan: "conversion" }, token, "PUT");
  const summary = (await api("/admin/finance")).data;
  assert.equal(summary.totals.receivedCents, 0); assert.equal(summary.totals.paidCustomers, 0);
  assert.equal(summary.plans.find((p) => p.key === "conversion").assignedUsers, 1);
  assert.equal(summary.totals.customers, userRepository.listAll().length - 1);
});

test("receipts retain exact cents, plan snapshot and unique customer counts; replay is idempotent", async () => {
  const user = await guest();
  const body = { requestId: randomUUID(), userId: user.user.id, planKey: "explorer", amountCents: 9901, receivedDate: "2026-09-06", note: "discount" };
  const first = await api("/admin/finance/receipts", body);
  assert.equal(first.status, 200); assert.equal(first.data.receipt.list_price_cents, 29900);
  assert.equal((await api("/admin/finance/receipts", body)).data.receipt.id, first.data.receipt.id);
  assert.equal((await api("/admin/finance/receipts", { ...body, amountCents: 1 })).status, 409);
  await api("/admin/finance/receipts", { ...body, requestId: randomUUID(), planKey: "growth", amountCents: 59900 });
  await api(`/admin/users/${user.user.id}/plan`, { plan: "conversion" }, token, "PUT");
  const summary = (await api("/admin/finance")).data;
  assert.equal(summary.totals.receivedCents, 69801); assert.equal(summary.totals.paidCustomers, 1);
  assert.equal(summary.plans.find((p) => p.key === "explorer").purchasingUsers, 1);
  assert.equal(summary.receipts.find((r) => r.id === body.requestId).plan_key, "explorer");
});

test("invalid amounts, dates and administrator receipts are rejected", async () => {
  const user = await guest();
  const body = { requestId: randomUUID(), userId: user.user.id, planKey: "growth", amountCents: 59900, receivedDate: "2026-09-06", note: "" };
  for (const patch of [{ amountCents: -1 }, { amountCents: 0 }, { amountCents: 0.5 }, { amountCents: 100000001 }, { receivedDate: "2026-02-30" }, { planKey: "unknown" }, { userId: admin.id }]) {
    assert.equal((await api("/admin/finance/receipts", { ...body, ...patch })).status, 400);
  }
});

test("void retains audit history, excludes revenue, and is repeatable without double subtraction", async () => {
  const before = adminFinanceService.summary();
  const receipt = before.receipts.find((r) => r.status === "recorded");
  const route = `/admin/finance/receipts/${receipt.id}/void`;
  assert.equal((await api(route, {})).status, 200);
  assert.equal((await api(route, {})).status, 200);
  const after = adminFinanceService.summary();
  assert.equal(after.totals.receivedCents, before.totals.receivedCents - receipt.amount_cents);
  const voided = after.receipts.find((r) => r.id === receipt.id);
  assert.equal(voided.status, "void"); assert.equal(voided.voided_by, admin.id);
});

test("database initialization does not erase finance or quota audit records", () => {
  const before = adminFinanceService.summary();
  initDatabase();
  assert.deepEqual(adminFinanceService.summary(), before);
  assert.ok(db.prepare("SELECT COUNT(*) AS count FROM trial_quota_adjustments").get().count > 0);
});

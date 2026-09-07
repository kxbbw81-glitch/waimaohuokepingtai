import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";

// 使用独立内存数据库与临时 skill 目录，测试不接触业务数据。
const skillDir = mkdtempSync(path.join(tmpdir(), "trade-quota-test-"));
process.env.DATABASE_PATH = ":memory:";
process.env.ACQUISITION_SKILLS_DIR = skillDir;
const { db, initDatabase } = await import("../src/db.js");
initDatabase();
const { guestTrialService } = await import("../src/services/guestTrialService.js");
const { taskService } = await import("../src/services/taskService.js");
const { installResearchFixture } = await import("./helpers/researchFixture.js");
installResearchFixture();
const { userRepository } = await import("../src/repositories/userRepository.js");
const { router } = await import("../src/routes.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const app = express();
app.use(express.json());
app.use("/api", router);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
const input = { product: "industrial parts", market: "Germany", targetCount: 20 };

async function guest() {
  const hash = randomUUID();
  const session = await guestTrialService.init(hash, hash);
  return { ...session, hash, user: userRepository.findById(session.user.id) };
}

async function finish(taskId) { await taskService.runTask(taskId); }

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  db.close();
  rmSync(skillDir, { recursive: true, force: true });
});

test("20 customer slots permit one group; exhausted users can still read results", async () => {
  const session = await guest();
  const task = taskService.createTask(session.user, input);
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 0);
  assert.throws(() => taskService.createTask(session.user, input), { code: "QUOTA_EXHAUSTED" });
  await finish(task.id);
  assert.equal(taskService.getTask(session.user, task.id).leads.length, 20);
  assert.equal(taskService.getSession(session.user).guestTrial.remaining_quota, 0);
  const restored = await guestTrialService.init(session.hash, session.hash);
  assert.equal(restored.remaining_quota, 0);
});

test("partial groups charge customer counts; concurrency rejection does not charge", async () => {
  const session = await guest();
  const task = taskService.createTask(session.user, { ...input, targetCount: 5 });
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 15);
  assert.throws(() => taskService.createTask(session.user, { ...input, targetCount: 5 }), { code: "UPGRADE_REQUIRED" });
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 15);
  await finish(task.id);
  taskService.getTask(session.user, task.id);
  assert.throws(() => taskService.createTask(session.user, input), (error) => {
    assert.equal(error.code, "QUOTA_EXHAUSTED");
    assert.equal(error.data.remaining_quota, 15);
    return true;
  });
  taskService.createTask(session.user, { ...input, targetCount: 15 });
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 0);
});

test("failed insert rolls back quota and task counters", async () => {
  const session = await guest();
  db.exec("CREATE TEMP TRIGGER reject_test_task BEFORE INSERT ON tasks BEGIN SELECT RAISE(ABORT, 'test insert failure'); END");
  try {
    assert.throws(() => taskService.createTask(session.user, input), /test insert failure/);
    assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 20);
    assert.equal(userRepository.findById(session.user.id).allowance_used, 0);
  } finally {
    db.exec("DROP TRIGGER reject_test_task");
  }
});

test("historical task-count balance is corrected; administrator grants 20 customers", async () => {
  const session = await guest();
  const task = taskService.createTask(session.user, input);
  db.prepare("UPDATE guest_trials SET remaining_quota = 19 WHERE guest_id = ?").run(session.guest_id);
  assert.equal((await guestTrialService.init(session.hash, session.hash)).remaining_quota, 0);
  assert.equal(guestTrialService.listAll().find((row) => row.guest_id === session.guest_id).remaining_quota, 0);
  await finish(task.id);
  taskService.getTask(session.user, task.id);
  assert.equal(guestTrialService.adminAddQuota(session.guest_id, 20).remaining_quota, 20);
  taskService.createTask(session.user, input);
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 0);
});

test("historical overuse does not swallow a new administrator grant", async () => {
  const session = await guest();
  const task = taskService.createTask(session.user, input);
  db.prepare("UPDATE tasks SET target_count = 40 WHERE id = ?").run(task.id);
  assert.equal(guestTrialService.adminAddQuota(session.guest_id, 20).remaining_quota, 20);
});

test("blocked guests cannot create tasks; cancelled tasks retain reservation", async () => {
  const session = await guest();
  guestTrialService.adminBlock(session.guest_id, true);
  assert.throws(() => taskService.createTask(session.user, input), { status: 403 });
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 20);
  guestTrialService.adminBlock(session.guest_id, false);
  const task = taskService.createTask(session.user, input);
  taskService.cancelTask(session.user, task.id);
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 0);
});

test("legacy guests are limited and administrators are unaffected", async () => {
  const legacy = userRepository.create({ id: randomUUID(), email: null, passwordHash: null, role: "guest", plan: "explorer", experienceCode: randomUUID(), allowanceTotal: 1, allowanceUsed: 0, createdAt: new Date().toISOString() });
  taskService.createTask(legacy, input);
  assert.throws(() => taskService.createTask(legacy, input), { code: "QUOTA_EXHAUSTED" });
  const admin = userRepository.create({ id: randomUUID(), email: null, passwordHash: null, role: "admin", plan: "conversion", experienceCode: randomUUID(), allowanceTotal: 0, allowanceUsed: 0, createdAt: new Date().toISOString() });
  assert.equal(guestTrialService.getQuota(admin), null);
  taskService.createTask(admin, input);
  taskService.createTask(admin, input);
});

test("HTTP duplicate submissions allow only one group, preserve structured error and gates", async () => {
  const session = await guest();
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` };
  const responses = await Promise.all([1, 2].map(() => fetch(`${base}/tasks`, { method: "POST", headers, body: JSON.stringify(input) })));
  assert.deepEqual(responses.map((response) => response.status).sort(), [200, 403]);
  const rejected = await responses.find((response) => response.status === 403).json();
  assert.equal(rejected.code, "QUOTA_EXHAUSTED");
  assert.equal(rejected.data.guest_id, session.guest_id);
  assert.equal(rejected.data.remaining_quota, 0);
  const gate = await fetch(`${base}/research/deep`, { method: "POST", headers, body: "{}" });
  assert.equal((await gate.json()).code, "UPGRADE_REQUIRED");
  const obsolete = await fetch(`${base}/guest/deduct`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guest_id: session.guest_id }) });
  assert.equal(obsolete.status, 401);
});

test("invalid task request does not reserve quota", async () => {
  const session = await guest();
  const response = await fetch(`${base}/tasks`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` }, body: JSON.stringify({ ...input, product: "" }) });
  assert.equal(response.status, 400);
  assert.equal(guestTrialService.getQuota(session.user).remaining_quota, 20);
});

test("database initialization remains idempotent", () => {
  initDatabase();
  assert.ok(db.prepare("SELECT COUNT(*) AS count FROM guest_trials").get().count > 0);
});

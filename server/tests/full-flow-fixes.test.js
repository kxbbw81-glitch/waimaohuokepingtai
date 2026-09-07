import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import express from "express";
import ExcelJS from "exceljs";

// 所有写入限定在内存数据库；Agent、AI和SMTP使用显式替身，不接触客户或付费服务。
const temp = mkdtempSync(path.join(tmpdir(), "trade-fixes-test-"));
process.env.DATABASE_PATH = ":memory:";
process.env.ACQUISITION_SKILLS_DIR = temp;
process.env.JWT_SECRET = randomUUID();
const { db, initDatabase } = await import("../src/db.js");
initDatabase();
const { router } = await import("../src/routes.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const { guestTrialService } = await import("../src/services/guestTrialService.js");
const { taskService } = await import("../src/services/taskService.js");
const { researchAgentClient } = await import("../src/services/researchAgentClient.js");
const { professionalService } = await import("../src/services/professionalService.js");
const { userRepository } = await import("../src/repositories/userRepository.js");
const { professionalRepository } = await import("../src/repositories/professionalRepository.js");
const { signUser } = await import("../src/middleware/auth.js");
const { smtpClient } = await import("../src/services/smtpClient.js");
const { aiClient } = await import("../src/services/aiClient.js");
const { parseCustomsFile } = await import("../src/services/customsParser.js");
const { publicEvidence } = await import("../src/services/publicEvidence.js");
const { installResearchFixture, fixtureLeads } = await import("./helpers/researchFixture.js");
const restoreAgent = installResearchFixture();
const fixtureBatch = researchAgentClient.batch;
const app = express();
app.use(express.json({ limit: "15mb" }));
app.use("/api", router);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
const input = { product: "Test industrial pumps", market: "Germany", targetCount: 20 };
const servers = [];

async function user(plan = "explorer", role = "guest") {
  const key = randomUUID();
  const session = await guestTrialService.init(key, key);
  db.prepare("UPDATE users SET plan=?,role=? WHERE id=?").run(plan, role, session.user.id);
  return userRepository.findById(session.user.id);
}
async function req(auth, method, route, body) {
  const response = await fetch(base + route, {
    method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${signUser(auth)}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  let json;
  try { json = JSON.parse(buffer.toString()); } catch {}
  return { status: response.status, json, data: json?.data, buffer };
}
async function good(auth, method, route, body) {
  const response = await req(auth, method, route, body);
  assert.equal(response.status, 200, `${route}: ${JSON.stringify(response.json)}`);
  return response.data;
}
async function mailFixture() {
  const auth = await user("conversion");
  const customer = (await good(auth, "POST", "/customer-ledger", {
    company: "Isolated Buyer " + randomUUID(), country: "Germany", contactEmail: "buyer@example.test"
  })).customer;
  const mailbox = (await good(auth, "POST", "/mailboxes", {
    label: "Isolated mailbox", email: "sender@example.test", smtpHost: "smtp.example.test",
    smtpPort: 587, smtpPass: "TEST_SECRET_NOT_RETURNED", status: "mock_connected"
  })).mailbox;
  const draft = (await good(auth, "POST", "/email-drafts", { customerId: customer.id, subject: "Test subject", body: "Test editable body" })).draft;
  return { auth, customer, mailbox, draft };
}
async function approval(fixture) {
  const { auth, customer, mailbox, draft } = fixture;
  return good(auth, "POST", `/email-drafts/${draft.id}/approve`, {
    mailboxId: mailbox.id, revision: draft.revision, recipientEmail: customer.contactEmail,
    evidenceUrl: "https://buyer.example.test/contact", confirmed: true
  });
}
async function send(fixture, approved) {
  return req(fixture.auth, "POST", `/email-drafts/${fixture.draft.id}/send`, {
    mailboxId: fixture.mailbox.id, approvalId: approved.approvalId
  });
}
after(async () => {
  restoreAgent();
  for (const s of [server, ...servers]) await new Promise(resolve => s.close(resolve));
  db.close();
  rmSync(temp, { recursive: true, force: true });
});

test("both guest endpoints bind to the same device; obsolete anonymous bypass is rejected", async () => {
  const body = { device_hash: randomUUID() };
  const a = await good(null, "POST", "/guest/init", body);
  const b = await good(null, "POST", "/auth/guest", body);
  assert.equal(a.guest_id, b.guest_id);
  assert.equal(a.remaining_quota, 20);
  assert.equal((await req(null, "POST", "/auth/guest", {})).status, 400);
});

test("authorization uses current database role rather than a stale administrator token", async () => {
  const admin = await user("conversion", "admin");
  db.prepare("UPDATE users SET role='guest' WHERE id=?").run(admin.id);
  assert.equal((await req(admin, "GET", "/admin/finance")).status, 403);
});

test("customer code lookup and hydration never expose another user's records", async () => {
  const owner = await user(), stranger = await user();
  const task = taskService.createTask(owner, input);
  await taskService.runTask(task.id);
  const lead = taskService.getTask(owner, task.id).leads[0];
  assert.equal(lead.inLedger, true);
  assert.equal((await req(stranger, "GET", `/leads/code/${lead.customerCode}`)).status, 404);
  assert.equal((await req(stranger, "POST", "/customer-ledger", { customerCode: lead.customerCode })).status, 404);
  assert.equal((await good(owner, "GET", `/leads/code/${lead.customerCode}`)).alreadyInLedger, true);
  assert.equal((await req(stranger, "GET", `/tasks/${task.id}`)).status, 403);
});

test("60-customer task executes three groups, has 60 actual results and no time-based fabricated progress", async () => {
  const auth = await user("growth");
  guestTrialService.adminAddQuota(guestTrialService.getQuota(auth).guest_id, 40);
  const task = taskService.createTask(auth, { ...input, targetCount: 60 });
  db.prepare("UPDATE tasks SET created_at='2020-01-01' WHERE id=?").run(task.id);
  assert.equal(taskService.getTask(auth, task.id).verifiedCount, 0);
  const calls = [];
  researchAgentClient.batch = async (...args) => { calls.push(args[2]); return fixtureBatch(...args); };
  try { await taskService.runTask(task.id); } finally { researchAgentClient.batch = fixtureBatch; }
  assert.deepEqual(calls, [20, 20, 20]);
  const result = taskService.getTask(auth, task.id);
  assert.equal(result.status, "completed");
  assert.equal(result.verifiedCount, 60);
  assert.equal(result.leads.length, 60);
  assert.equal(result.currentGroup, 3);
  assert.equal(result.groupVerifiedCount, 20);
});

test("partial and failed Agent tasks release unused slots without filling with samples", async () => {
  const auth = await user();
  const task = taskService.createTask(auth, input);
  researchAgentClient.batch = async task => ({ leads: fixtureLeads(task, 3), candidateCount: 8 });
  try { await taskService.runTask(task.id); } finally { researchAgentClient.batch = fixtureBatch; }
  assert.equal(taskService.getTask(auth, task.id).status, "partial");
  assert.equal(taskService.getTask(auth, task.id).leads.length, 3);
  assert.equal(guestTrialService.getQuota(auth).remaining_quota, 17);
  const failed = taskService.createTask(auth, { ...input, targetCount: 17 });
  researchAgentClient.batch = async () => { throw new Error("Test service unavailable"); };
  try { await taskService.runTask(failed.id); } finally { researchAgentClient.batch = fixtureBatch; }
  assert.equal(taskService.getTask(auth, failed.id).status, "failed");
  assert.equal(guestTrialService.getQuota(auth).remaining_quota, 17);
});

test("unconfigured Agent neither starts a task nor charges quota", async () => {
  const auth = await user();
  researchAgentClient.configured = () => false;
  try { assert.throws(() => taskService.createTask(auth, input), { code: "AGENT_NOT_CONFIGURED" }); }
  finally { researchAgentClient.configured = () => true; }
  assert.equal(guestTrialService.getQuota(auth).remaining_quota, 20);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tasks WHERE user_id=?").get(auth.id).n, 0);
});

test("legacy sample tasks are marked degraded and do not occupy Agent concurrency", async () => {
  const auth = await user();
  guestTrialService.adminAddQuota(guestTrialService.getQuota(auth).guest_id, 20);
  const old = taskService.createTask(auth, input);
  db.prepare("UPDATE tasks SET execution_mode='legacy_demo' WHERE id=?").run(old.id);
  const view = taskService.getTask(auth, old.id);
  assert.equal(view.status, "legacy_demo");
  assert.equal(view.degraded, true);
  taskService.createTask(auth, input);
});

test("high-tier skills cannot be submitted by low-tier users", async () => {
  const auth = await user(), admin = await user("conversion", "admin");
  const skills = (await good(admin, "GET", "/acquisition-skills")).skills;
  const locked = skills.find(skill => skill.minPlan === "conversion");
  assert.ok(locked);
  const response = await req(auth, "POST", "/tasks", { ...input, acquisitionSkillId: locked.id });
  assert.equal(response.json.code, "UPGRADE_REQUIRED");
  assert.equal(guestTrialService.getQuota(auth).remaining_quota, 20);
});

test("license is separate from plan and revenue; granting is audited, idempotent and admin-only", async () => {
  const auth = await user("conversion"), admin = await user("conversion", "admin");
  const task = taskService.createTask(auth, input);
  await taskService.runTask(task.id);
  assert.throws(() => taskService.createTask(auth, input), { code: "QUOTA_EXHAUSTED" });
  const body = { mode: "licensed", note: "Test authorization only", requestId: randomUUID() };
  const url = `/admin/users/${auth.id}/access`;
  assert.equal((await req(auth, "PUT", url, body)).status, 403);
  await good(admin, "PUT", url, body);
  await good(admin, "PUT", url, body);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM access_grants WHERE user_id=?").get(auth.id).n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM admin_receipts WHERE user_id=?").get(auth.id).n, 0);
  assert.equal(guestTrialService.getQuota(userRepository.findById(auth.id)).unlimited, true);
  taskService.createTask(auth, input);
});

test("customs template retains quantity17; empty uploads and server paths are rejected", async () => {
  const auth = await user("growth");
  const text = "进口商名称,国家或地区,产品名称,HS编码,交易日期,交易数量\nTest Buyer,DE,Pump,8413,2026-09-01,17";
  const data = await good(auth, "POST", "/customs/imports", { fileName: "test.csv", fileBase64: Buffer.from(text).toString("base64") });
  assert.equal(data.usedTemplate, true);
  assert.equal(data.records[0].transactionCount, 17);
  for (const body of [{ fileName: "empty.csv", fileBase64: Buffer.from("Importer,Product\n").toString("base64") }, { fileName: "x.csv", filePath: "C:/private/not-uploaded.csv" }]) {
    assert.equal((await req(auth, "POST", "/customs/imports", body)).status, 400);
  }
  assert.equal((await good(auth, "GET", "/customs/imports")).imports.length, 1);
});

test("customs handles multiline quoted cells, first-column importer and invalid-date row numbers", () => {
  const content = 'Importer,Product,Date,Quantity\n\n"Buyer\nGroup",Pump,2026-02-30,17\n';
  const parsed = parseCustomsFile({ fileName: "x.csv", fileBase64: Buffer.from(content).toString("base64") });
  assert.equal(parsed.records.length, 1);
  assert.match(parsed.records[0].importerName, /Buyer\nGroup/);
  assert.equal(parsed.rowErrors[0].row, 3);
  assert.equal(parsed.rowErrors[0].level, "warning");
  const tooMany = "Importer,Product\n" + Array.from({ length: 2001 }, (_, i) => `Buyer${i},Pump`).join("\n");
  assert.throws(() => parseCustomsFile({ fileName: "x.csv", fileBase64: Buffer.from(tooMany).toString("base64") }), { status: 400 });
});

test("mail requires approval; mock send is explicit and sent drafts cannot be edited or repeated", async () => {
  const f = await mailFixture();
  assert.equal(JSON.stringify(f.mailbox).includes("TEST_SECRET_NOT_RETURNED"), false);
  assert.equal((await req(f.auth, "POST", `/email-drafts/${f.draft.id}/send`, { mailboxId: f.mailbox.id })).status, 400);
  const approved = await approval(f);
  const sent = await send(f, approved);
  assert.equal(sent.status, 200);
  assert.equal(sent.data.sentEmail.status, "sent_mock");
  assert.equal((await send(f, approved)).status >= 400, true);
  assert.equal((await req(f.auth, "PUT", `/email-drafts/${f.draft.id}`, { status: "draft", body: "changed" })).status, 409);
  assert.notEqual(professionalRepository.findCustomer(f.customer.id, f.auth.id).stage, "已联系");
});

test("editing approved content invalidates approval and requires a new preview", async () => {
  const f = await mailFixture(), approved = await approval(f);
  await good(f.auth, "PUT", `/email-drafts/${f.draft.id}`, { body: "Changed price: needs confirmation again" });
  assert.equal((await send(f, approved)).status, 400);
  assert.equal(professionalRepository.findDraft(f.draft.id, f.auth.id).status, "draft");
});

test("disabled mailboxes and trial real-SMTP sends are rejected", async () => {
  const f = await mailFixture();
  const approved = await approval(f);
  await good(f.auth, "PUT", `/mailboxes/${f.mailbox.id}`, { status: "disabled" });
  assert.equal((await send(f, approved)).status, 400);
  await good(f.auth, "PUT", `/mailboxes/${f.mailbox.id}`, { status: "connected" });
  await assert.rejects(() => approval(f), /体验账号/);
  assert.equal(professionalRepository.findDraft(f.draft.id, f.auth.id).status, "draft");
});

test("concurrent confirmed sends reserve atomically and call SMTP only once", async () => {
  const f = await mailFixture();
  db.prepare("UPDATE users SET access_mode='licensed' WHERE id=?").run(f.auth.id);
  await good(f.auth, "PUT", `/mailboxes/${f.mailbox.id}`, { status: "connected" });
  const approved = await approval(f);
  const original = smtpClient.send;
  let calls = 0;
  smtpClient.send = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 60)); return { messageId: "TEST_SMTP_ONLY", accepted: ["buyer@example.test"], rejected: [] }; };
  try {
    const responses = await Promise.all([send(f, approved), send(f, approved)]);
    assert.equal(responses.filter(r => r.status === 200).length, 1);
    assert.equal(calls, 1);
    assert.equal(professionalRepository.listSentEmails(f.auth.id).length, 1);
    assert.equal(professionalRepository.findCustomer(f.customer.id, f.auth.id).stage, "已联系");
    assert.equal(professionalRepository.listFollowups(f.auth.id).length, 1);
  } finally { smtpClient.send = original; }
});

test("SMTP uncertain result stays locked and cannot be retried", async () => {
  const f = await mailFixture();
  db.prepare("UPDATE users SET access_mode='licensed' WHERE id=?").run(f.auth.id);
  await good(f.auth, "PUT", `/mailboxes/${f.mailbox.id}`, { status: "connected" });
  const approved = await approval(f);
  const original = smtpClient.send;
  smtpClient.send = async () => { throw new Error("Simulated post-send timeout"); };
  try {
    assert.equal((await send(f, approved)).json.code, "SEND_UNCERTAIN");
    assert.equal(professionalRepository.findDraft(f.draft.id, f.auth.id).status, "send_uncertain");
    assert.equal((await send(f, approved)).status >= 400, true);
  } finally { smtpClient.send = original; }
});

test("inbox accepts missing optional associations and opt-out blocks future sending", async () => {
  const f = await mailFixture();
  const m = (await good(f.auth, "POST", "/inbox/messages", {
    fromEmail: f.customer.contactEmail, subject: "Unsubscribe", body: "Do not contact me again."
  })).message;
  const result = await good(f.auth, "POST", `/inbox/messages/${m.id}/analyze`, {});
  assert.equal(result.message.analysis.optedOut, true);
  assert.equal(professionalRepository.findCustomer(f.customer.id, f.auth.id).email_opt_out, 1);
  await assert.rejects(() => approval(f), /退订/);
});

test("Codex not connected and malformed AI replies degrade honestly; valid compatible response works", async () => {
  const auth = await user("growth");
  assert.equal((await aiClient.test(auth.id)).ok, false);
  assert.equal((await aiClient.research(auth.id, "lite", { company: "Test" })).degraded, true);
  const stub = express();
  stub.use(express.json());
  let content = "{}";
  stub.post("/v1/chat/completions", (req, res) => res.json({ choices: [{ message: { content } }] }));
  const ai = stub.listen(0, "127.0.0.1");
  servers.push(ai);
  await new Promise(resolve => ai.once("listening", resolve));
  await good(auth, "PUT", "/ai-settings", { provider: "compatible", baseUrl: `http://127.0.0.1:${ai.address().port}/v1`, apiKey: "TEST_ONLY", model: "test" });
  assert.equal((await aiClient.research(auth.id, "lite", { company: "Test" })).degraded, true);
  content = JSON.stringify({ checks: [1, 2, 3].map(i => ({ item: "Check" + i, result: "Pending review", source: "Test source" })), conclusion: "Test" });
  const result = await aiClient.research(auth.id, "lite", { company: "Test" });
  assert.equal(result.degraded, false);
  assert.equal(result.mode, "ai_assessment");
});

test("evidence verifier rejects local, metadata and placeholder addresses before HTTP", async () => {
  for (const url of ["http://localhost/", "http://127.0.0.1/", "http://169.254.169.254/", "https://example.com/", "file:///etc/passwd", "https://site.invalid/"]) {
    await assert.rejects(() => publicEvidence(url));
  }
});

test("professional workbook still has three sheets, filters and formulas; explorer gate remains", async () => {
  const growth = await user("growth"), explorer = await user();
  const response = await req(growth, "GET", "/exports/excel");
  assert.equal(response.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(response.buffer);
  assert.equal(wb.worksheets.length, 3);
  assert.ok(wb.worksheets.some(sheet => sheet.autoFilter));
  let formulas = 0;
  for (const sheet of wb.worksheets) sheet.eachRow(row => row.eachCell(cell => { if (cell.formula) formulas++; }));
  assert.ok(formulas);
  assert.equal((await req(explorer, "GET", "/exports/excel")).json.code, "UPGRADE_REQUIRED");
});

test("feature gates retain all 32 role/feature combinations and structured upgrade errors", async () => {
  const { PLANS, FEATURES } = await import("../src/services/planService.js");
  const gates = [["excel_export", "GET", "/exports/excel"], ["customs_import", "GET", "/customs/template"],
    ["multi_mailbox", "GET", "/mailboxes"], ["email_send", "GET", "/sent-emails"],
    ["inbox_ai", "GET", "/inbox/messages"], ["product_knowledge_base", "GET", "/knowledge/stats"],
    ["deep_research", "POST", "/research/deep"], ["feishu_export", "POST", "/exports/feishu"]];
  for (const role of ["explorer", "growth", "conversion", "admin"]) {
    const auth = await user(role === "admin" ? "conversion" : role, role === "admin" ? "admin" : "guest");
    for (const [key, method, route] of gates) {
      const feature = FEATURES[key], rank = PLANS[auth.plan].rank;
      const allowed = role === "admin" || (rank >= PLANS[feature.minPlan].rank && (!feature.maxPlan || rank <= PLANS[feature.maxPlan].rank));
      const result = await req(auth, method, route, method === "POST" ? { company: "Isolated test" } : undefined);
      assert.equal(result.status, allowed ? 200 : 403, role + "/" + key);
      if (!allowed) assert.equal(result.json.code, "UPGRADE_REQUIRED");
    }
  }
});

test("daily email and monthly customs caps still reject excess requests", async () => {
  const f = await mailFixture();
  for (let i = 0; i < 100; i++) professionalRepository.createSentEmail({
    id: randomUUID(), userId: f.auth.id, mailboxId: f.mailbox.id, draftId: f.draft.id,
    customerId: f.customer.id, recipientEmail: f.customer.contactEmail, providerMessageId: "TEST_" + i,
    status: "sent_mock", sentAt: new Date().toISOString()
  });
  const approved = await approval(f);
  assert.equal((await send(f, approved)).json.code, "UPGRADE_REQUIRED");
  const auth = await user("growth");
  const records = Array.from({ length: 3000 }, (_, i) => ({ importerName: "Test buyer " + i, country: "Germany", productName: "Pump" }));
  await good(auth, "POST", "/customs/imports", { fileName: "cap.csv", records });
  assert.equal((await req(auth, "POST", "/customs/imports", { fileName: "excess.csv", records: [records[0]] })).json.code, "UPGRADE_REQUIRED");
});

test("historical sample customers are excluded from workbench metrics and CSV marks their origin", async () => {
  const auth = await user();
  const task = taskService.createTask(auth, input);
  await taskService.runTask(task.id);
  db.prepare("UPDATE tasks SET execution_mode='legacy_demo' WHERE id=?").run(task.id);
  const board = await good(auth, "GET", "/workbench");
  assert.equal(board.customers.total, 0);
  assert.equal(board.customers.historicalSamples, 20);
  const csv = await req(auth, "GET", "/exports/csv");
  assert.match(csv.buffer.toString(), /历史演示样例/);
});

test("migration never adopts a different account's same-name lead code", async () => {
  const owner = await user(), other = await user();
  const task = taskService.createTask(owner, { ...input, targetCount: 1 });
  await taskService.runTask(task.id);
  const lead = taskService.getTask(owner, task.id).leads[0];
  const customer = professionalService.createCustomer(other, { company: lead.company });
  db.prepare("UPDATE customer_accounts SET customer_code=NULL WHERE id=?").run(customer.id);
  initDatabase();
  assert.notEqual(professionalRepository.findCustomer(customer.id, other.id).customer_code, lead.customerCode);
});

test("restart preserves uncertain-send lock, and mailbox deletion retains send audit", async () => {
  const { mailSafetyService } = await import("../src/services/mailSafetyService.js");
  const f = await mailFixture();
  const approved = await approval(f);
  await send(f, approved);
  assert.equal((await req(f.auth, "DELETE", `/mailboxes/${f.mailbox.id}`)).status, 409);
  const another = await mailFixture();
  db.prepare("UPDATE email_drafts SET status='sending' WHERE id=?").run(another.draft.id);
  mailSafetyService.recoverInterruptedSends();
  assert.equal(professionalRepository.findDraft(another.draft.id, another.auth.id).status, "send_uncertain");
});

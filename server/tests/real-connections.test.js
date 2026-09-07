import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { writeFileSync, existsSync } from "node:fs";

process.env.DATABASE_PATH = ":memory:";
process.env.CODEX_BRIDGE_ENABLED = "0";
const { db, initDatabase } = await import("../src/db.js");
initDatabase();
const { guestTrialService } = await import("../src/services/guestTrialService.js");
const { professionalService } = await import("../src/services/professionalService.js");
const { imapService, imapTransport } = await import("../src/services/imapService.js");
const { acquisitionEngine, acquisitionTransport } = await import("../src/services/acquisitionEngine.js");
const { aiClient } = await import("../src/services/aiClient.js");
const { codexBridge, codexProcess } = await import("../src/services/codexBridge.js");
const { resolvePublicHost } = await import("../src/services/publicEvidence.js");
const { router } = await import("../src/routes.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const { signUser } = await import("../src/middleware/auth.js");
const app = express(); app.use(express.json()); app.use("/api", router); app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise(resolve => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
async function fixture(plan = "conversion", licensed = true) {
  const key = randomUUID();
  const session = await guestTrialService.init(key, key);
  const id = session.user.id;
  db.prepare("UPDATE users SET plan=?,access_mode=? WHERE id=?").run(plan, licensed ? "licensed" : "trial", id);
  const auth = { id, role: "guest" };
  return auth;
}
async function mailbox() {
  const auth = await fixture();
  const box = professionalService.createMailbox(auth, { label: "Test", email: "seller@example.test", smtpHost: "smtp.example.test", smtpPort: 587, smtpPass: "SMTP_SECRET", status: "mock_connected" });
  db.prepare("UPDATE mailboxes SET status='connected' WHERE id=?").run(box.id);
  const input = { host: "imap.example.test", username: "seller@example.test", password: "IMAP_SECRET", enabled: true };
  imapService.save(auth.id, box.id, input);
  return { auth, box, input };
}
const eml = Buffer.from("From: Buyer <buyer@example.test>\r\nTo: seller@example.test\r\nSubject: Product inquiry\r\nDate: Mon, 7 Sep 2026 09:00:00 +0800\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nPlease quote 20 units.\r\n");
function transport(rows, validity = "1", next = 2) {
  return { validity, next, list: async () => rows, source: async () => eml, close: async () => {} };
}

test("IMAP settings never return credentials, blank preserves and explicit clear removes", async () => {
  const { auth, box, input } = await mailbox();
  const result = imapService.settings(auth.id, box.id);
  assert.equal(JSON.stringify(result).includes("IMAP_SECRET"), false);
  imapService.save(auth.id, box.id, { ...input, password: "" });
  assert.equal(db.prepare("SELECT imap_pass FROM mailbox_sync_settings WHERE mailbox_id=?").get(box.id).imap_pass, "IMAP_SECRET");
  imapService.save(auth.id, box.id, { ...input, enabled: false, clearPassword: true });
  assert.equal(imapService.settings(auth.id, box.id).passwordStatus, "not_configured");
});
test("IMAP rejects trials, mock mailboxes and cross-account access before connecting", async () => {
  const { auth, box } = await mailbox(); let calls = 0;
  const original = imapTransport.connect; imapTransport.connect = async () => { calls++; throw Error("must not connect"); };
  try {
    db.prepare("UPDATE users SET access_mode='trial' WHERE id=?").run(auth.id);
    await assert.rejects(imapService.sync(auth.id, box.id), /真实收信/);
    db.prepare("UPDATE users SET access_mode='licensed' WHERE id=?").run(auth.id);
    db.prepare("UPDATE mailboxes SET status='mock_connected' WHERE id=?").run(box.id);
    await assert.rejects(imapService.sync(auth.id, box.id), /真实收信/);
    const other = await fixture(); assert.throws(() => imapService.settings(other.id, box.id), /不存在/);
    assert.equal(calls, 0);
  } finally { imapTransport.connect = original; }
});
test("real EML parser imports once, UID reset deduplicates and does not trigger AI or sending", async () => {
  const { auth, box } = await mailbox();
  const original = imapTransport.connect;
  imapTransport.connect = async () => transport([{ uid: 1, size: eml.length }]);
  try {
    assert.equal((await imapService.sync(auth.id, box.id)).imported, 1);
    assert.equal((await imapService.sync(auth.id, box.id)).imported, 0);
    imapTransport.connect = async () => transport([{ uid: 1, size: eml.length }], "2");
    assert.equal((await imapService.sync(auth.id, box.id)).imported, 0);
    const rows = db.prepare("SELECT * FROM inbox_messages WHERE user_id=?").all(auth.id);
    assert.equal(rows.length, 1); assert.match(rows[0].body, /quote 20/);
    assert.equal(rows[0].translation, ""); assert.equal(rows[0].analysis_json, "{}");
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sent_emails WHERE user_id=?").get(auth.id).n, 0);
  } finally { imapTransport.connect = original; }
});
test("IMAP oversized messages skip download; failures retain cursor and set retry backoff", async () => {
  const { auth, box } = await mailbox(); const original = imapTransport.connect;
  imapTransport.connect = async () => ({ ...transport([{ uid: 1, size: 3000000 }]), source: () => { throw Error("must not download"); } });
  try {
    assert.equal((await imapService.sync(auth.id, box.id)).skipped, 1);
    imapTransport.connect = async () => { throw Error("PRIVATE_SECRET"); };
    await assert.rejects(imapService.sync(auth.id, box.id), error => !error.message.includes("PRIVATE_SECRET"));
    const row = db.prepare("SELECT * FROM mailbox_sync_settings WHERE mailbox_id=?").get(box.id);
    assert.equal(row.last_uid, 1); assert.equal(row.status, "sync_error"); assert.ok(Date.parse(row.next_sync_at) > Date.now());
  } finally { imapTransport.connect = original; }
});
test("IMAP configuration change during fetch prevents stale data writes", async () => {
  const { auth, box, input } = await mailbox(); const original = imapTransport.connect;
  imapTransport.connect = async () => ({ ...transport([{ uid: 1, size: eml.length }]), source: async () => {
    imapService.save(auth.id, box.id, { ...input, enabled: false }); return eml;
  } });
  try {
    await assert.rejects(imapService.sync(auth.id, box.id), /配置已变更/);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM inbox_messages WHERE user_id=?").get(auth.id).n, 0);
  } finally { imapTransport.connect = original; }
});
test("new routes retain structured upgrade gate and never expose stored search key", async () => {
  const auth = await fixture("explorer");
  const headers = { Authorization: `Bearer ${signUser(auth)}`, "Content-Type": "application/json" };
  const denied = await fetch(base + "/mailboxes/unknown/imap", { headers });
  assert.equal(denied.status, 403); assert.equal((await denied.json()).code, "UPGRADE_REQUIRED");
  const response = await fetch(base + "/search-settings", { method: "PUT", headers, body: JSON.stringify({ enabled: true, apiKey: "SEARCH_SECRET" }) });
  assert.equal(response.status, 200); assert.equal((await response.text()).includes("SEARCH_SECRET"), false);
});
test("acquisition requires model plus search and checks quotes while prioritizing manual rules", async () => {
  const auth = await fixture("explorer");
  const ready = aiClient.configured, old = { ...acquisitionTransport };
  aiClient.configured = () => false;
  try {
    acquisitionEngine.save(auth.id, { enabled: true, apiKey: "TEST" });
    assert.equal(acquisitionEngine.configured(auth.id), false);
    aiClient.configured = () => true;
    const page = "Verified German distributor of industrial pumps for manufacturing buyers. Official product catalogue and company contact information.";
    acquisitionTransport.search = async () => [{ url: "https://buyer.invalid/pumps", title: "Buyer" }];
    acquisitionTransport.evidence = async () => page;
    acquisitionTransport.chat = async (id, system, prompt) => {
      assert.match(system, /手动目标规则优先/); assert.equal(JSON.parse(prompt).rules.market, "Germany");
      return { ok: true, text: JSON.stringify({ matched: true, company: "Test buyer", country: "Germany", products: "pumps", fitScore: 80, confidenceScore: 70,
        quote: page, riskFlags: [], personalizationHook: "Product fit", outreachSubject: "Pumps", outreachBody: "Please confirm requirements." }) };
    };
    const task = { user_id: auth.id, market: "Germany", product: "Pumps" };
    assert.equal((await acquisitionEngine.batch(task, null, 20, [], new AbortController().signal)).leads.length, 1);
    acquisitionTransport.evidence = async () => "Different business information with no matching quote. This source does not substantiate the proposed company evidence.";
    assert.equal((await acquisitionEngine.batch(task, null, 20, [], new AbortController().signal)).leads.length, 0);
  } finally { aiClient.configured = ready; Object.assign(acquisitionTransport, old); }
});
test("Codex fails closed when disabled, public-bound or assigned to a different owner", async () => {
  const auth = await fixture();
  await assert.rejects(codexBridge.generate(auth.id, "test", "test"), /未启用/);
  const old = { enabled: process.env.CODEX_BRIDGE_ENABLED, host: process.env.HOST, owner: process.env.CODEX_BRIDGE_OWNER_ID };
  try {
    process.env.CODEX_BRIDGE_ENABLED = "1"; process.env.HOST = "0.0.0.0"; process.env.CODEX_BRIDGE_OWNER_ID = auth.id;
    assert.equal(codexBridge.status(auth.id).ready, false);
    process.env.HOST = "127.0.0.1"; process.env.CODEX_BRIDGE_OWNER_ID = "other";
    assert.equal(codexBridge.status(auth.id).allowed, false);
  } finally {
    for (const [key, value] of Object.entries({ CODEX_BRIDGE_ENABLED: old.enabled, HOST: old.host, CODEX_BRIDGE_OWNER_ID: old.owner }))
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
});
test("public host resolver rejects loopback and metadata without connecting", async () => {
  await assert.rejects(resolvePublicHost("127.0.0.1"), /公网/);
  await assert.rejects(resolvePublicHost("169.254.169.254"), /公网/);
});

test("Codex subprocess contract uses stdin, read-only sandbox and secret-free environment; temp output is cleaned", async () => {
  const auth = await fixture();
  const keys = ["CODEX_BRIDGE_ENABLED", "HOST", "CODEX_BRIDGE_OWNER_ID", "CODEX_CLI_PATH", "PRIVATE_SERVICE_SECRET"];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const original = codexProcess.spawn; let output;
  try {
    process.env.CODEX_BRIDGE_ENABLED = "1"; process.env.HOST = "127.0.0.1";
    process.env.CODEX_BRIDGE_OWNER_ID = auth.id; process.env.CODEX_CLI_PATH = process.execPath;
    process.env.PRIVATE_SERVICE_SECRET = "must-not-inherit";
    codexProcess.spawn = (file, args, options) => {
      assert.equal(options.shell, false); assert.equal(options.windowsHide, true);
      assert.equal(args[args.indexOf("--sandbox") + 1], "read-only");
      assert.ok(args.includes("--ignore-user-config")); assert.ok(args.includes("shell_tool"));
      assert.equal(options.env.PRIVATE_SERVICE_SECRET, undefined); assert.equal(args.at(-1), "-");
      output = args[args.indexOf("-o") + 1];
      const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
      child.kill = () => child.emit("close", 1);
      child.stdin.on("finish", () => { writeFileSync(output, '{"ok":true}'); child.emit("close", 0); });
      return child;
    };
    assert.equal(await codexBridge.generate(auth.id, "JSON only", "test inquiry"), '{"ok":true}');
    assert.equal(existsSync(output), false);
  } finally {
    codexProcess.spawn = original;
    for (const key of keys) if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
  }
});

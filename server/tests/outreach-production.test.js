import test, { after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import express from "express";

process.env.DATABASE_PATH = ":memory:";
process.env.DEPLOYMENT_MODE = "cloud";
const { db, initDatabase } = await import("../src/db.js");
initDatabase();
const { guestTrialService } = await import(
  "../src/services/guestTrialService.js"
);
const { professionalService: pro } = await import(
  "../src/services/professionalService.js"
);
const {
  outreachService: service,
  processOutreachQueue,
  startOutreachWorker,
} = await import("../src/services/outreachService.js");
const { aiClient } = await import("../src/services/aiClient.js");
const { router } = await import("../src/routes.js");
const { signUser } = await import("../src/middleware/auth.js");
const { errorHandler } = await import("../src/middleware/errorHandler.js");
const app = express();
app.use(express.json());
app.use("/api", router);
app.use(errorHandler);
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}/api`;
const original = { chat: aiClient.chat, configured: aiClient.configured };
function mockAi() {
  aiClient.configured = () => true;
  aiClient.chat = async (_id, _system, prompt) => {
    const data = JSON.parse(prompt);
    return {
      ok: true,
      text: JSON.stringify({
        subject: `${data.customer.company}: ${data.goal}`,
        body: `Hello ${data.customer.company} team,\n\nWould you like product information about ${data.product.name}?\nDay ${data.day}.\n${data.rules}\n\nKind regards, Sales Team`,
        reason: "按用户确认的产品资料提问，没有确认采购意向。",
      }),
    };
  };
}
afterEach(() => {
  Object.assign(aiClient, original);
  db.prepare(
    "UPDATE outreach_items SET status='failed' WHERE status IN ('queued','generating')",
  ).run();
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});
async function fixture(count = 1) {
  const key = randomUUID(),
    session = await guestTrialService.init(key, key),
    auth = { id: session.user.id, role: "guest" };
  db.prepare(
    "UPDATE users SET plan='conversion',access_mode='licensed' WHERE id=?",
  ).run(auth.id);
  const product = pro.createProduct(auth, {
    name: "Industrial fittings",
    keywords: "industrial",
    advantages: "Custom sizes available",
  });
  const customers = Array.from({ length: count }, (_, n) =>
    pro.createCustomer(auth, {
      company: `Buyer ${n} ${key.slice(0, 5)}`,
      country: "Germany",
      website: "https://buyer.example.test",
      contactEmail: `buyer${n}@example.test`,
      evidence: [
        "https://buyer.example.test/products",
        "https://buyer.example.test/contact",
      ],
      notes: "User verified industrial distribution business",
    }),
  );
  const input = {
    name: "德国客户首触达",
    customerIds: customers.map((c) => c.id),
    productId: product.id,
    seller: "Verified Seller Company supplies industrial fittings.",
    goal: "发送产品目录",
    language: "English",
    rules: "Do not mention price",
    confirmed: true,
  };
  mockAi();
  return { auth, product, customers, input };
}
async function generate(f) {
  const b = service.create(f.auth, f.input);
  for (let n = 0; n < f.customers.length; n++) await processOutreachQueue();
  return service.detail(f.auth, b.id);
}
async function api(auth, path, body, method = "POST") {
  const response = await fetch(base + path, {
    method,
    headers: {
      authorization: `Bearer ${signUser(auth)}`,
      "content-type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, payload: await response.json() };
}

test("batch uses owned ledger, product and real shared drafts; never sends automatically", async () => {
  const f = await fixture(2),
    b = await generate(f);
  assert.equal(b.items.length, 2);
  assert.ok(b.items.every((i) => i.status === "review"));
  assert.equal(pro.listDrafts(f.auth).length, 2);
  assert.equal(pro.listSentEmails(f.auth).length, 0);
  assert.equal(service.list(f.auth)[0].completed, 2);
});
test("API isolates users and validates seller confirmation and input", async () => {
  const f = await fixture(),
    other = await fixture(),
    b = service.create(f.auth, f.input);
  assert.equal(
    (await api(other.auth, `/outreach/batches/${b.id}`, undefined, "GET"))
      .status,
    404,
  );
  assert.equal(
    (
      await api(other.auth, `/outreach/items/${b.items[0].id}/review`, {
        action: "skip",
      })
    ).status,
    404,
  );
  assert.equal(
    (await api(other.auth, "/outreach/batches", f.input)).status,
    400,
  );
  assert.equal(
    (await api(f.auth, "/outreach/batches", { ...f.input, confirmed: false }))
      .status,
    400,
  );
  assert.equal(
    (await api(f.auth, "/outreach/batches", { ...f.input, customerIds: [] }))
      .status,
    400,
  );
});
test("batch limit is enforced by server independently from frontend", async () => {
  const f = await fixture(21);
  db.prepare("UPDATE users SET plan='explorer' WHERE id=?").run(f.auth.id);
  assert.throws(() => service.create(f.auth, f.input), /单批/);
});
test("missing evidence is needs_info without model calls; no configured AI creates no batch", async () => {
  const f = await fixture();
  let calls = 0;
  aiClient.chat = async () => {
    calls++;
    throw Error("should not be called");
  };
  db.prepare("UPDATE customer_accounts SET evidence_json='[]' WHERE id=?").run(
    f.customers[0].id,
  );
  const b = await generate(f);
  assert.equal(b.items[0].status, "needs_info");
  assert.equal(calls, 0);
  aiClient.configured = () => false;
  assert.throws(() => service.create(f.auth, f.input), /连接AI/);
  assert.equal(service.list(f.auth).length, 1);
});
test("invalid AI JSON and connection errors never silently produce templates", async () => {
  const f = await fixture();
  aiClient.chat = async () => ({ ok: true, text: "not JSON" });
  const b = await generate(f);
  assert.equal(b.items[0].status, "failed");
  assert.equal(pro.listDrafts(f.auth).length, 0);
  aiClient.chat = async () => ({
    ok: false,
    reason: "sensitive provider details",
  });
  service.rewrite(f.auth, b.id, { rules: "" });
  await processOutreachQueue();
  assert.equal(
    service.detail(f.auth, b.id).items[0].reason.includes("sensitive"),
    false,
  );
});
test("rewrite excludes approved and skipped versions; stale edits are rejected", async () => {
  const f = await fixture(3),
    b = await generate(f),
    [first, second, third] = b.items;
  service.review(f.auth, first.id, {
    action: "approve",
    revision: first.revision,
  });
  service.review(f.auth, second.id, { action: "skip" });
  service.rewrite(f.auth, b.id, { rules: "Ask for the purchasing contact" });
  await processOutreachQueue();
  const updated = service.detail(f.auth, b.id);
  assert.equal(updated.items[0].revision, first.revision);
  assert.equal(updated.items[1].revision, second.revision);
  assert.equal(updated.items[2].revision, third.revision + 1);
  assert.throws(
    () =>
      service.edit(f.auth, third.id, {
        revision: third.revision,
        subject: "Old edit",
        body: "Stale content must not overwrite.",
      }),
    /已被修改/,
  );
});
test("approval is bound to revision, old endpoint cannot change customer or bypass review", async () => {
  const f = await fixture(2),
    b = await generate(f),
    i = b.items[0];
  const box = pro.createMailbox(f.auth, {
    label: "Test mailbox",
    email: "seller@example.test",
    smtpHost: "smtp.example.test",
    smtpPort: 587,
  });
  const approval = {
    mailboxId: box.id,
    revision: i.revision,
    recipientEmail: i.contact_email,
    evidenceUrl: i.evidence[0],
    confirmed: true,
  };
  assert.throws(
    () => pro.approveDraft(f.auth, i.draft_id, approval),
    /生产台审核/,
  );
  service.review(f.auth, i.id, { action: "approve", revision: i.revision });
  const accepted = pro.approveDraft(f.auth, i.draft_id, approval);
  assert.ok(accepted.approvalId);
  assert.throws(
    () =>
      pro.updateDraft(f.auth, i.draft_id, { customerId: f.customers[1].id }),
    /不能更换客户/,
  );
  pro.updateDraft(f.auth, i.draft_id, { subject: "Changed via existing API" });
  assert.equal(service.detail(f.auth, b.id).items[0].status, "review");
  assert.throws(
    () =>
      pro.approveDraft(f.auth, i.draft_id, {
        ...approval,
        revision: i.revision + 1,
      }),
    /生产台审核/,
  );
});
test("followup duplicates, replies, opt-outs and premature sending are blocked", async () => {
  const f = await fixture(),
    b = await generate(f),
    i = b.items[0];
  service.review(f.auth, i.id, { action: "approve", revision: i.revision });
  service.followup(f.auth, i.id, { day: 3 });
  await processOutreachQueue();
  assert.throws(() => service.followup(f.auth, i.id, { day: 3 }), /已存在/);
  const next = service.detail(f.auth, b.id).items[1];
  service.review(f.auth, next.id, {
    action: "approve",
    revision: next.revision,
  });
  const box = pro.createMailbox(f.auth, {
    label: "Test mailbox",
    email: "seller@example.test",
    smtpHost: "smtp.example.test",
    smtpPort: 587,
  });
  const approval = {
    mailboxId: box.id,
    revision: next.revision,
    recipientEmail: next.contact_email,
    evidenceUrl: next.evidence[0],
    confirmed: true,
  };
  assert.throws(
    () => pro.approveDraft(f.auth, next.draft_id, approval),
    /真实发送满3天/,
  );
  db.prepare("UPDATE customer_accounts SET stage='已回复' WHERE id=?").run(
    i.customer_id,
  );
  assert.throws(
    () => service.followup(f.auth, i.id, { day: 7 }),
    /已回复或退订/,
  );
  assert.throws(
    () =>
      pro.approveDraft(f.auth, i.draft_id, {
        ...approval,
        revision: i.revision,
      }),
    /客户已回复/,
  );
});
test("opt-out received during model call stops generation", async () => {
  const f = await fixture();
  const generateReply = aiClient.chat;
  aiClient.chat = async (...args) => {
    const result = await generateReply(...args);
    db.prepare("UPDATE customer_accounts SET email_opt_out=1 WHERE id=?").run(
      f.customers[0].id,
    );
    return result;
  };
  const b = await generate(f);
  assert.equal(b.items[0].status, "failed");
  assert.equal(pro.listDrafts(f.auth).length, 0);
});
test("verified evidence excerpts are passed to AI and retained next to sources", async () => {
  const f = await fixture(); let captured;
  const originalChat = aiClient.chat;
  db.prepare("UPDATE customer_accounts SET evidence_json=? WHERE id=?").run(JSON.stringify(["https://buyer.example.test/products\nIndustrial distribution in Germany."]), f.customers[0].id);
  aiClient.chat = async (...args) => { captured = JSON.parse(args[2]); return originalChat(...args); };
  const b = await generate(f);
  assert.equal(captured.customer.evidence[0].quote, "Industrial distribution in Germany.");
  assert.equal(b.items[0].evidence[0], "https://buyer.example.test/products");
  assert.equal(b.items[0].evidenceFacts[0].quote, "Industrial distribution in Germany.");
});
test("customer deletion while model is running leaves no orphan draft", async () => {
  const f = await fixture(), originalChat = aiClient.chat;
  aiClient.chat = async (...args) => { db.prepare("DELETE FROM customer_accounts WHERE id=?").run(f.customers[0].id); return originalChat(...args); };
  const b = await generate(f); assert.equal(b.items.length, 0); assert.equal(pro.listDrafts(f.auth).length, 0);
});
test("evidence changes during AI generation cannot be attached to an old draft", async () => {
  const f = await fixture(), originalChat = aiClient.chat;
  aiClient.chat = async (...args) => { db.prepare("UPDATE customer_accounts SET evidence_json=? WHERE id=?").run(JSON.stringify(["https://new-evidence.example.test"]), f.customers[0].id); return originalChat(...args); };
  const b = await generate(f);
  assert.equal(b.items[0].status, "failed"); assert.match(b.items[0].reason, /资料已变化/);
  assert.equal(pro.listDrafts(f.auth).length, 0);
});
test("draft deletion can be recovered and database initialization preserves batches", async () => {
  const f = await fixture(), b = await generate(f), i = b.items[0];
  pro.deleteDraft(f.auth, i.draft_id);
  assert.equal(service.detail(f.auth, b.id).items[0].status, "failed");
  service.rewrite(f.auth, b.id, { rules: "" }); await processOutreachQueue();
  const recovered = service.detail(f.auth, b.id).items[0];
  assert.notEqual(recovered.draft_id, i.draft_id); initDatabase();
  assert.equal(service.detail(f.auth, b.id).items[0].draft_id, recovered.draft_id);
});
test("background rewrite cannot overwrite concurrent edit from old API", async () => {
  const f = await fixture(),
    b = await generate(f),
    i = b.items[0],
    generateReply = aiClient.chat;
  service.rewrite(f.auth, b.id, { rules: "Shorten" });
  aiClient.chat = async (...args) => {
    pro.updateDraft(f.auth, i.draft_id, { subject: "Human edit preserved" });
    return generateReply(...args);
  };
  await processOutreachQueue();
  assert.equal(pro.listDrafts(f.auth)[0].subject, "Human edit preserved");
});
test("restart marks interrupted work without repeating paid model calls", async () => {
  const f = await fixture(),
    b = service.create(f.auth, f.input);
  const timer = startOutreachWorker();
  clearInterval(timer);
  assert.equal(service.detail(f.auth, b.id).items[0].status, "failed");
  assert.match(service.detail(f.auth, b.id).items[0].reason, /重启/);
});

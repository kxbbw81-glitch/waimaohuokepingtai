import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "../db.js";
import { userRepository } from "../repositories/userRepository.js";
import { professionalRepository } from "../repositories/professionalRepository.js";
import { hasFeature } from "./planService.js";
import { licenseService } from "./licenseService.js";
import { resolvePublicHost } from "./publicEvidence.js";

const active = new Set();
const limit = 2 * 1024 * 1024;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const configSchema = z.object({ host: z.string().trim().min(3).max(253).regex(/^[a-zA-Z0-9.-]+$/),
  username: z.string().trim().min(1).max(320), password: z.string().max(1000).optional(),
  clearPassword: z.boolean().optional(), enabled: z.boolean() });

// 只读INBOX，固定校验过的公网地址并保持原始TLS主机名，不修改已读状态。
export const imapTransport = {
  async connect(settings) {
    const [address] = await resolvePublicHost(settings.imap_host);
    const client = new ImapFlow({ host: address.address, port: 993, secure: true,
      tls: { servername: settings.imap_host, rejectUnauthorized: true },
      auth: { user: settings.imap_user, pass: settings.imap_pass }, logger: false,
      disableAutoIdle: true, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 30000 });
    client.on("error", () => {});
    try {
      await client.connect();
      const lock = await client.getMailboxLock("INBOX", { readOnly: true });
      return { validity: String(client.mailbox.uidValidity), next: Number(client.mailbox.uidNext),
        async list(start, end) {
          const rows = [];
          for await (const item of client.fetch(`${start}:${end}`, { uid: true, size: true }, { uid: true })) rows.push(item);
          return rows.sort((a, b) => a.uid - b.uid);
        },
        async source(uid) {
          const { content } = await client.download(uid, undefined, { uid: true, maxBytes: limit + 1 });
          const chunks = []; let bytes = 0;
          for await (const chunk of content) { bytes += chunk.length; chunks.push(chunk); if (bytes > limit) break; }
          return Buffer.concat(chunks);
        },
        async close() { lock.release(); client.close(); }
      };
    } catch { client.close(); throw fail("收信连接失败，请检查IMAP地址、授权码和邮箱服务状态", 502); }
  }
};

function owned(userId, id, live = false) {
  const user = userRepository.findById(userId);
  licenseService.assertUser(user);
  if (!hasFeature(user, "inbox_ai")) throw fail("当前套餐不支持自动收信", 403);
  const mailbox = professionalRepository.findMailbox(id, userId);
  if (!mailbox) throw fail("邮箱不存在", 404);
  if (live && (mailbox.status !== "connected" || (user.role !== "admin" && user.access_mode !== "licensed")))
    throw fail("真实收信仅限已授权账号的connected邮箱，体验和模拟邮箱不连接真实服务", 403);
  return mailbox;
}
const config = id => db.prepare("SELECT * FROM mailbox_sync_settings WHERE mailbox_id=?").get(id);
function assertRevision(userId, id, revision) {
  owned(userId, id, true);
  if (config(id)?.revision !== revision) throw fail("收信配置已变更，请重新同步", 409);
}

export const imapService = {
  settings(userId, id) {
    owned(userId, id);
    const row = config(id);
    return { host: row?.imap_host || "", username: row?.imap_user || "", port: 993,
      enabled: Boolean(row?.enabled), passwordStatus: row?.imap_pass ? "configured_local" : "not_configured",
      status: row?.status || "not_configured", lastSyncAt: row?.last_sync_at || "", nextSyncAt: row?.next_sync_at || "" };
  },
  save(userId, id, input) {
    owned(userId, id);
    const data = configSchema.parse(input), old = config(id);
    const password = data.clearPassword ? "" : data.password || old?.imap_pass || "";
    if (data.enabled) { owned(userId, id, true); if (!password) throw fail("启用自动收信前请填写独立的IMAP授权码"); }
    const changed = old && (old.imap_host !== data.host || old.imap_user !== data.username);
    db.prepare(`INSERT INTO mailbox_sync_settings(mailbox_id,imap_host,imap_user,imap_pass,enabled,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(mailbox_id) DO UPDATE SET imap_host=excluded.imap_host,
      imap_user=excluded.imap_user,imap_pass=excluded.imap_pass,enabled=excluded.enabled,
      revision=revision+1,status='not_tested',next_sync_at='',error_count=0,updated_at=excluded.updated_at`)
      .run(id, data.host, data.username, password, Number(data.enabled), new Date().toISOString());
    // 换收件账号后从新邮箱最近100个UID开始，旧消息仍保留。
    if (changed) {
      db.prepare("UPDATE mailbox_sync_settings SET uid_validity='',last_uid=0 WHERE mailbox_id=?").run(id);
      db.prepare("DELETE FROM imap_seen WHERE mailbox_id=?").run(id);
    }
    return this.settings(userId, id);
  },
  async test(userId, id) {
    owned(userId, id, true);
    const settings = config(id);
    if (!settings?.imap_pass) throw fail("请先保存IMAP地址和授权码");
    const connection = await imapTransport.connect(settings);
    try { assertRevision(userId, id, settings.revision); db.prepare("UPDATE mailbox_sync_settings SET status='connected' WHERE mailbox_id=?").run(id); }
    finally { await connection.close(); }
    return this.settings(userId, id);
  },
  async sync(userId, id) {
    owned(userId, id, true);
    const settings = config(id);
    if (!settings?.enabled || !settings.imap_pass) throw fail("请先保存配置并启用自动收信");
    if (active.has(id)) throw fail("该邮箱正在同步，请稍后刷新", 409);
    active.add(id);
    let connection;
    const counts = { imported: 0, skipped: 0 };
    try {
      connection = await imapTransport.connect(settings);
      const validity = connection.validity;
      const reset = validity !== settings.uid_validity;
      const start = reset ? Math.max(1, connection.next - 100) : settings.last_uid + 1;
      const end = Math.min(connection.next - 1, start + 499);
      const rows = start <= end ? await connection.list(start, end) : [];
      for (const row of rows) {
        assertRevision(userId, id, settings.revision);
        if (db.prepare("SELECT 1 FROM imap_seen WHERE mailbox_id=? AND uid_validity=? AND uid=?").get(id, validity, row.uid)) continue;
        let source, parsed, outcome = "oversized";
        if (row.size <= limit) {
          source = await connection.source(row.uid);
          if (!source) throw fail("邮件在同步期间发生变化，请重试", 502);
          if (source.length <= limit) {
            parsed = await simpleParser(source, { skipHtmlToText: true, skipTextToHtml: true, skipImageLinks: true });
            outcome = parsed.from?.value?.[0]?.address ? "imported" : "missing_sender";
          }
        }
        const hash = createHash("sha256").update(source || `${validity}:${row.uid}:oversized`).digest("hex");
        assertRevision(userId, id, settings.revision);
        const now = new Date().toISOString();
        db.exec("BEGIN IMMEDIATE");
        try {
          const inserted = db.prepare("INSERT OR IGNORE INTO imap_seen(mailbox_id,uid_validity,uid,source_hash,outcome,created_at) VALUES(?,?,?,?,?,?)")
            .run(id, validity, row.uid, hash, outcome, now).changes;
          if (inserted && outcome === "imported") {
            const from = parsed.from.value[0].address.slice(0, 320);
            const customer = db.prepare("SELECT id FROM customer_accounts WHERE user_id=? AND lower(contact_email)=lower(?) LIMIT 1").get(userId, from);
            professionalRepository.createInboxMessage({ id: randomUUID(), userId, mailboxId: id, customerId: customer?.id || null,
              fromEmail: from, subject: (parsed.subject || "（无主题）").slice(0, 500),
              body: (parsed.text || "此邮件仅含HTML或附件，请在原邮箱查看。").slice(0, 100000),
              receivedAt: parsed.date && Number.isFinite(parsed.date.getTime()) ? parsed.date.toISOString() : now,
              status: "received", translation: "", analysis: {}, createdAt: now, updatedAt: now });
            counts.imported++;
          } else counts.skipped++;
          db.prepare("UPDATE mailbox_sync_settings SET uid_validity=?,last_uid=? WHERE mailbox_id=?").run(validity, row.uid, id);
          db.exec("COMMIT");
        } catch (error) { db.exec("ROLLBACK"); throw error; }
      }
      assertRevision(userId, id, settings.revision);
      const now = new Date();
      db.prepare("UPDATE mailbox_sync_settings SET uid_validity=?,last_uid=?,last_sync_at=?,next_sync_at=?,status='synced',error_count=0 WHERE mailbox_id=?")
        .run(validity, Math.max(0, end), now.toISOString(), new Date(+now + 300000).toISOString(), id);
      return { ...counts, ...this.settings(userId, id) };
    } catch (error) {
      const errors = Math.min(10, settings.error_count + 1);
      db.prepare("UPDATE mailbox_sync_settings SET status='sync_error',error_count=?,next_sync_at=? WHERE mailbox_id=? AND revision=?")
        .run(errors, new Date(Date.now() + Math.min(3600000, 300000 * 2 ** (errors - 1))).toISOString(), id, settings.revision);
      throw error.status ? error : fail("收信同步失败，已保留同步位置，请检查服务后重试", 502);
    } finally { try { await connection?.close(); } finally { active.delete(id); } }
  }
};

export function startImapWorker() {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const rows = db.prepare(`SELECT s.mailbox_id,m.user_id FROM mailbox_sync_settings s JOIN mailboxes m ON m.id=s.mailbox_id
        WHERE s.enabled=1 AND s.next_sync_at<=?`).all(new Date().toISOString());
      for (const row of rows) { try { await imapService.sync(row.user_id, row.mailbox_id); } catch { /* 错误已记录，按退避时间重试。 */ } }
    } finally { busy = false; }
  }, 30000);
  timer.unref();
  return () => clearInterval(timer);
}

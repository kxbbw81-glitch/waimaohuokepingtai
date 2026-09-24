import { createHash, randomUUID } from "node:crypto";
import { db } from "../db.js";
import { professionalRepository as repo } from "../repositories/professionalRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { hasFeature, planQuotas } from "./planService.js";
import { smtpClient } from "./smtpClient.js";
import { isDemoCustomer } from "./dataProvenance.js";
import { licenseService } from "./licenseService.js";

const fail = (message, status = 409) => { throw Object.assign(new Error(message), { status }); };
function context(auth, draftId, mailboxId) {
  const user = userRepository.findById(auth.id);
  licenseService.assertUser(user);
  if (!hasFeature(user, "email_send")) fail("需要邮件发送权限", 403);
  const draft = repo.findDraft(draftId, auth.id), mailbox = repo.findMailbox(mailboxId, auth.id);
  if (!draft || !mailbox) fail("草稿或邮箱不存在", 404);
  const customer = repo.findCustomer(draft.customer_id, auth.id);
  if (!customer?.contact_email) fail("请先填写并核验公开商务邮箱", 400);
  if (mailbox.status === "connected" && isDemoCustomer(customer)) fail("历史演示客户不能真实发送，请重新核验并建立真实客户记录", 400);
  if (customer.email_opt_out) fail("客户已退订，禁止再次发送", 403);
  // 生产台审核不能被旧草稿接口绕过，审核版本须与实际发送正文一致。
  const production = db.prepare("SELECT * FROM outreach_items WHERE draft_id=?").get(draftId);
  if (production) {
    if (production.status !== "approved" || production.approved_revision !== draft.revision) fail("请先在开发信生产台审核当前版本");
    const replied = ["已回复", "已报价", "已成交"].includes(customer.stage) || db.prepare("SELECT 1 FROM inbox_messages WHERE user_id=? AND (customer_id=? OR lower(from_email)=lower(?)) LIMIT 1").get(auth.id, customer.id, customer.contact_email);
    if (replied) fail("客户已回复，停止开发信发送并交由沟通助手处理");
    if (production.day_offset) {
      const parent = repo.findDraft(production.parent_draft_id, auth.id);
      if (!parent || parent.revision !== production.parent_revision) fail("首封内容已变化，请重新准备跟进");
      const first = db.prepare("SELECT sent_at FROM sent_emails WHERE draft_id=? AND user_id=? AND status='sent_smtp' ORDER BY sent_at DESC LIMIT 1").get(production.parent_draft_id, auth.id);
      if (!first || Date.now() < Date.parse(first.sent_at) + production.day_offset * 86400000) fail(`首封真实发送满${production.day_offset}天后才能发送此跟进`);
    }
  }
  if (!["connected", "mock_connected"].includes(mailbox.status)) fail("邮箱已停用，不能发送", 400);
  if (mailbox.status === "connected" && user.role !== "admin" && user.access_mode !== "licensed") fail("体验账号不允许真实发送邮件", 403);
  return { user, draft, mailbox, customer };
}
function fingerprint({ draft, mailbox, customer }) {
  // 核准绑定正文、收件人和发件配置，任一变化都必须重新预览确认。
  return createHash("sha256").update(JSON.stringify([draft.id, draft.revision, draft.subject, draft.body,
    customer.id, customer.contact_email, customer.email_opt_out, mailbox.id, mailbox.email, mailbox.smtp_host,
    mailbox.smtp_port, mailbox.smtp_user, mailbox.smtp_pass, mailbox.smtp_secure, mailbox.status])).digest("hex");
}
export const mailSafetyService = {
  recoverInterruptedSends() {
    // 进程退出前可能已送达SMTP，重启后只锁定，不重新发送。
    db.prepare("UPDATE email_drafts SET status='send_uncertain' WHERE status='sending'").run();
  },
  approve(auth, draftId, input) {
    const c = context(auth, draftId, input.mailboxId);
    if (c.draft.status !== "draft") fail("此草稿不能重新确认");
    if (input.confirmed !== true || input.revision !== c.draft.revision || input.recipientEmail.toLowerCase() !== c.customer.contact_email.toLowerCase()) fail("草稿或收件人已变化，请重新预览");
    const source = new URL(input.evidenceUrl);
    if (!["https:", "http:"].includes(source.protocol) || source.username || source.password) fail("请填写公开商务邮箱的网页来源", 400);
    const approvalId = randomUUID(), now = new Date();
    db.prepare("INSERT INTO send_approvals (id,user_id,draft_id,mailbox_id,snapshot,evidence_url,created_at,expires_at) VALUES (?,?,?,?,?,?,?,?)")
      .run(approvalId, auth.id, draftId, input.mailboxId, fingerprint(c), source.href, now.toISOString(), new Date(now.getTime()+600000).toISOString());
    return { approvalId, expiresAt: new Date(now.getTime()+600000).toISOString(), mode: c.mailbox.status === "connected" ? "smtp" : "mock" };
  },
  async send(auth, draftId, input) {
    let c;
    db.exec("BEGIN IMMEDIATE");
    try {
      c = context(auth, draftId, input.mailboxId);
      const approval = db.prepare("SELECT * FROM send_approvals WHERE id=? AND user_id=? AND draft_id=? AND mailbox_id=?")
        .get(input.approvalId || "", auth.id, draftId, input.mailboxId);
      if (!approval || approval.consumed || approval.expires_at < new Date().toISOString() || approval.snapshot !== fingerprint(c)) fail("确认已过期或内容已变化，请重新预览确认", 400);
      if (c.draft.status !== "draft") fail("草稿已发送或正在发送，不能重复提交");
      const today = new Date(); today.setHours(0,0,0,0);
      const reserved = db.prepare("SELECT COUNT(*) n FROM email_drafts WHERE user_id=? AND status IN ('sending','send_uncertain')").get(auth.id).n;
      if (repo.countSentSince(auth.id, today.toISOString()) + reserved >= planQuotas(c.user).dailySendLimit) {
        throw Object.assign(new Error("今日发送额度已用完"), { status: 403, code: "UPGRADE_REQUIRED", data: { feature: "email_send", requiredPlan: "conversion", requiredPlanName: "转化版" } });
      }
      db.prepare("UPDATE email_drafts SET status='sending' WHERE id=? AND user_id=?").run(draftId, auth.id);
      db.prepare("UPDATE send_approvals SET consumed=1 WHERE id=?").run(approval.id);
      db.exec("COMMIT");
    } catch (error) { db.exec("ROLLBACK"); throw error; }
    let smtp;
    try {
      smtp = c.mailbox.status === "connected" ? await smtpClient.send(c.mailbox, c.draft, c.customer) : null;
      if (smtp && (!smtp.accepted?.length || smtp.rejected?.length)) fail("SMTP 未确认接受收件人，发送结果需要人工核对", 502);
      const sentAt = new Date().toISOString();
      db.exec("BEGIN IMMEDIATE");
      try {
        const sent = repo.createSentEmail({ id: randomUUID(), userId: auth.id, mailboxId: c.mailbox.id, draftId,
          customerId: c.customer.id, recipientEmail: c.customer.contact_email, providerMessageId: smtp?.messageId || `mock-${randomUUID()}`,
          status: smtp ? "sent_smtp" : "sent_mock", sentAt });
        repo.markDraftSent(draftId, auth.id, sentAt);
        // 模拟发送不推进真实客户阶段；真实首封成功才安排下一步。
        if (smtp) {
          db.prepare("UPDATE customer_accounts SET stage='已联系' WHERE id=? AND user_id=? AND stage IN ('新线索','已筛选','待开发')").run(c.customer.id, auth.id);
          if (!repo.hasPendingFollowupForCustomer(auth.id, c.customer.id)) {
            const due = new Date(); due.setDate(due.getDate()+3);
            repo.createFollowup({ id: randomUUID(), userId: auth.id, customerId: c.customer.id, dueDate: `${due.getFullYear()}-${String(due.getMonth()+1).padStart(2,"0")}-${String(due.getDate()).padStart(2,"0")}`, action: "首封邮件发送后第3天跟进", status: "pending", note: "真实发送后自动安排", createdAt: sentAt, updatedAt: sentAt });
          }
        }
        db.exec("COMMIT"); return sent;
      } catch (error) { db.exec("ROLLBACK"); throw error; }
    } catch (error) {
      // 网络超时可能发生在SMTP已接受后，禁止盲目重发。需核对邮箱发送记录。
      db.prepare("UPDATE email_drafts SET status='send_uncertain' WHERE id=? AND user_id=? AND status='sending'").run(draftId, auth.id);
      throw Object.assign(new Error("发送结果待人工核对，草稿已锁定以防重复发送。请检查发件箱或联系管理员。"), { status: 502, code: "SEND_UNCERTAIN" });
    }
  }
};

import { useEffect, useState } from "react";
import { request } from "../api.js";

// 邮件发送（转化版模块）：草稿选择邮箱发送，保留人工确认；每日 100 封配额。
export function SendMail({ plan, onError }) {
  const [drafts, setDrafts] = useState([]);
  const [mailboxes, setMailboxes] = useState([]);
  const [sentToday, setSentToday] = useState(0);
  const [mailboxId, setMailboxId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const quotas = plan?.quotas || {};
  const today = new Date().toISOString().slice(0, 10);

  async function load() {
    try {
      const [draftData, mailboxData, sentData] = await Promise.all([
        request("/email-drafts"),
        request("/mailboxes"),
        request("/sent-emails").catch(() => ({ sentEmails: [] }))
      ]);
      setDrafts(draftData.drafts || []);
      setMailboxes(mailboxData.mailboxes || []);
      setMailboxId((current) => current || mailboxData.mailboxes?.[0]?.id || "");
      setSentToday((sentData.sentEmails || []).filter((item) => String(item.sentAt).slice(0, 10) === today).length);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => { load(); }, []);

  async function send(draft) {
    setError("");
    try {
      await request(`/email-drafts/${draft.id}/send`, { method: "POST", body: { mailboxId } });
      setMessage(`已发送至 ${draft.company}（发送前已人工确认）。`);
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function addMailbox() {
    setError("");
    try {
      await request("/mailboxes", {
        method: "POST",
        body: { label: `Mailbox ${mailboxes.length + 1}`, email: `sales${mailboxes.length + 1}@example.com`, smtpHost: "smtp.example.com", smtpPort: 587 }
      });
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">EMAIL SENDING · 转化版模块</p><h2>邮件发送</h2><p>从开发信草稿一键进入发送流程，全部保留人工确认；每日 {quotas.dailySendLimit ?? 100} 封、{quotas.mailboxLimit ?? 5} 个邮箱内切换。</p></div>
        <span className="panelStatus">发送配额 {quotas.dailySendLimit ?? 100} 封/日</span>
      </div>
      <div className="usageStrip">
        <span className="usageChip">今日发信 <b>{sentToday} / {quotas.dailySendLimit ?? 100} 封</b></span>
        <span className="usageChip">SMTP 邮箱 <b>{mailboxes.length} / {quotas.mailboxLimit ?? 5} 个</b></span>
      </div>
      <section className="modulePanel">
        <div className="panelBody">
          <div className="gateRow unlocked">
            <span><b>发件邮箱</b>：{mailboxes.length} / {quotas.mailboxLimit ?? 5} 个（SMTP Mock）。失败重试与打开情况记录在「发送记录」。</span>
            <button className="upBtn" onClick={addMailbox} type="button">新增邮箱</button>
          </div>
          <label className="mailboxPick">
            <span>使用邮箱：</span>
            <select value={mailboxId} onChange={(e) => setMailboxId(e.target.value)}>
              {mailboxes.map((mailbox) => <option key={mailbox.id} value={mailbox.id}>{mailbox.label} · {mailbox.email}</option>)}
            </select>
          </label>
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
          <div className="leadMiniList">
            {drafts.filter((draft) => draft.status !== "sent_locked").length ? drafts.filter((draft) => draft.status !== "sent_locked").map((draft) => (
              <article className="wbCustomer" key={draft.id}>
                <div><strong>{draft.company}</strong><span>{draft.subject}</span></div>
                <button className="miniBtn" onClick={() => send(draft)} type="button">确认发送</button>
              </article>
            )) : <p className="mutedCopy">暂无待发送草稿。生成开发信草稿后会出现在这里。</p>}
          </div>
        </div>
      </section>
    </section>
  );
}

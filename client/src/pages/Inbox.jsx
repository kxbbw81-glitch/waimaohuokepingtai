import { useEffect, useState } from "react";
import { request } from "../api.js";
import { Plus, RefreshCw } from "lucide-react";

// AI 收件箱 / 回复分析（转化版模块）：客户回复 → 翻译 → 意向分析 → 再触达。
export function Inbox({ plan, onError }) {
  const [messages, setMessages] = useState([]);
  const [mailboxes, setMailboxes] = useState([]);
  const [mailboxId, setMailboxId] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fromEmail: "", subject: "", body: "" });

  async function importMessage(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await request("/inbox/messages", { method: "POST", body: form });
      setForm({ fromEmail: "", subject: "", body: "" }); setImporting(false); await load();
    } catch (err) { setError(err.message); onError?.(err); }
    finally { setBusy(false); }
  }

  async function load() {
    try {
      const data = await request("/inbox/messages");
      setMessages(data.messages || []);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => {
    load();
    request("/mailboxes").then(data => setMailboxes(data.mailboxes || [])).catch(err => setError(err.message));
  }, []);

  async function sync() {
    setBusy(true); setError(""); setSyncMessage("");
    try {
      const data = await request(`/mailboxes/${mailboxId}/sync`, { method: "POST", body: {} });
      setSyncMessage(`同步完成：新增 ${data.imported} 封，跳过 ${data.skipped} 封。`); await load();
    } catch (err) { setError(err.message); onError?.(err); }
    finally { setBusy(false); }
  }

  async function act(message, action) {
    setError("");
    try {
      await request(`/inbox/messages/${message.id}/${action}`, { method: "POST", body: {} });
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">AI INBOX</p><h2>AI 收件箱 / 回复分析</h2><p>分析已导入的客户回复。自动收信尚未配置时，刷新仅读取已有消息，不代表已同步邮箱。</p></div>
        <span className="panelStatus">{messages.length} 条消息</span>
      </div>
      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid" style={{ marginBottom: 14 }}>
            <div className="exportCard">
              <strong>收件箱</strong>
              <small>已导入和已同步的客户回复</small>
              <label>同步邮箱<select aria-label="同步邮箱" value={mailboxId} onChange={e => setMailboxId(e.target.value)} disabled={busy}>
                <option value="">选择已配置IMAP的邮箱</option>{mailboxes.map(mailbox => <option key={mailbox.id} value={mailbox.id}>{mailbox.email}</option>)}
              </select></label>
              <button className="secondaryButton adminAction" type="button" disabled={busy || !mailboxId} onClick={sync}><RefreshCw size={16}/>{busy ? "处理中" : "从邮箱同步"}</button>
              <button className="go adminAction" onClick={load} type="button"><RefreshCw size={16}/>刷新收件箱</button>
              <button className="secondaryButton adminAction" onClick={() => setImporting(value => !value)} type="button"><Plus size={16}/>导入客户消息</button>
            </div>
            <div className="exportCard">
              <strong>回复分析</strong>
              <small>识别询盘意向、推荐下一步动作与跟进节奏。</small>
              <span className="usageChip">对消息点「AI 分析」</span>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}
          {syncMessage && <p role="status">{syncMessage}</p>}
          {importing && <form className="ledgerFormV2" onSubmit={importMessage}>
            <label>发件人邮箱<input type="email" required value={form.fromEmail} onChange={e => setForm({ ...form, fromEmail: e.target.value })}/></label>
            <label>主题<input required value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })}/></label>
            <label>客户原文<textarea required rows={5} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })}/></label>
            <button className="primaryButton" disabled={busy}>{busy ? "保存中" : "保存消息"}</button>
          </form>}
          {messages.length ? messages.map((message) => (
            <article className="wbCustomer" key={message.id} style={{ alignItems: "flex-start" }}>
              <div>
                <strong>{message.fromEmail} · {message.subject}</strong>
                <span>收到 {String(message.receivedAt).slice(0, 16).replace("T", " ")}</span>
                <p>{message.translation || message.body}</p>
                {message.analysis?.intent && <p className="qcTagline">意向：{message.analysis.intent} · 优先级 {message.analysis.priority} → {message.analysis.nextAction}</p>}
                {message.analysis?.degraded && <p className="formError">AI未完成分析，请人工处理原文。</p>}
              </div>
              <div style={{ display: "grid", gap: 6 }}>
                <button className="miniBtn" onClick={() => act(message, "translate")} type="button">翻译</button>
                <button className="miniBtn" onClick={() => act(message, "analyze")} type="button">AI 分析</button>
              </div>
            </article>
          )) : <p className="mutedCopy">收件箱暂无消息。导入客户回复后，这里会提供翻译与意向分析。</p>}
        </div>
      </section>
    </section>
  );
}

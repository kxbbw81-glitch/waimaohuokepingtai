import { useEffect, useState } from "react";
import { request } from "../api.js";

// AI 收件箱 / 回复分析（转化版模块）：客户回复 → 翻译 → 意向分析 → 再触达。
export function Inbox({ plan, onError }) {
  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");

  async function load() {
    try {
      const data = await request("/inbox/messages");
      setMessages(data.messages || []);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => { load(); }, []);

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
        <div><p className="eyebrow">AI INBOX · 转化版模块</p><h2>AI 收件箱 / 回复分析</h2><p>同步客户回复，自动翻译，识别意向并推荐下一步动作，构成「回复 → 分析 → 再触达」闭环。</p></div>
        <span className="panelStatus">{messages.length} 条消息</span>
      </div>
      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid" style={{ marginBottom: 14 }}>
            <div className="exportCard">
              <strong>收件箱</strong>
              <small>同步客户回复，自动翻译，按意向分级。</small>
              <button className="go" onClick={load} type="button">刷新收件箱</button>
            </div>
            <div className="exportCard">
              <strong>回复分析</strong>
              <small>识别询盘意向、推荐下一步动作与跟进节奏。</small>
              <span className="usageChip">对消息点「AI 分析」</span>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}
          {messages.length ? messages.map((message) => (
            <article className="wbCustomer" key={message.id} style={{ alignItems: "flex-start" }}>
              <div>
                <strong>{message.fromEmail} · {message.subject}</strong>
                <span>收到 {String(message.receivedAt).slice(0, 16).replace("T", " ")}</span>
                <p>{message.translation || message.body}</p>
                {message.analysis?.intent && <p className="qcTagline">意向：{message.analysis.intent} · 优先级 {message.analysis.priority} → {message.analysis.nextAction}</p>}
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

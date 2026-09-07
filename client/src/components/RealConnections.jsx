import { useEffect, useState } from "react";
import { request } from "../api.js";

// 密钥只用于提交，读取配置和切换邮箱时始终清空输入框。
export function RealConnections({ mailboxes = [], canReceive, onError }) {
  const [search, setSearch] = useState({ enabled: false, apiKey: "" });
  const [codex, setCodex] = useState(null);
  const [id, setId] = useState("");
  const [imap, setImap] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const report = error => { setMessage(error.message); onError?.(error); };
  useEffect(() => {
    let cancelled = false;
    request("/search-settings").then(data => { if (!cancelled) setSearch({ ...data, apiKey: "" }); }).catch(report);
    request("/ai-settings/codex-status").then(data => { if (!cancelled) setCodex(data); }).catch(report);
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    let cancelled = false;
    setImap(null);
    if (id) request(`/mailboxes/${id}/imap`).then(data => { if (!cancelled) setImap({ ...data, password: "" }); }).catch(report);
    return () => { cancelled = true; };
  }, [id]);
  async function perform(fn) {
    setBusy(true); setMessage("");
    try { await fn(); } catch (error) { report(error); } finally { setBusy(false); }
  }
  return <section className="modulePanel realConnections">
    <div className="panelBody">
      <h3>真实获客连接</h3>
      <form className="ledgerFormV2" onSubmit={event => { event.preventDefault(); perform(async () => {
        const data = await request("/search-settings", { method: "PUT", body: search });
        setSearch({ ...data, apiKey: "" }); setMessage("搜索配置已保存，创建任务后才调用服务。");
      }); }}>
        <label>Tavily 搜索 API Key<input type="password" autoComplete="new-password" value={search.apiKey} onChange={e => setSearch({ ...search, apiKey: e.target.value })}/></label>
        <span>搜索密钥：{search.apiKeyStatus === "configured_local" ? "已保存" : "未配置"} · AI：{search.aiReady ? "已配置，尚需实际调用验证" : "未配置"}</span>
        <label><input type="checkbox" checked={search.enabled} onChange={e => setSearch({ ...search, enabled: e.target.checked })}/>启用真实搜索，任务会消耗所配置搜索服务和AI的额度</label>
        <label><input type="checkbox" checked={Boolean(search.clearApiKey)} onChange={e => setSearch({ ...search, clearApiKey: e.target.checked })}/>清除已存搜索密钥</label>
        <button className="primaryButton" disabled={busy}>保存搜索配置</button>
      </form>
      <h3>本机 Codex</h3>
      <p>{codex?.ready ? "本机文本桥接配置已就绪，登录与额度尚需连接测试。" : "桥接未启用或当前账号未获授权。"}</p>
      <p className="lcHint">仅本机指定账号可调用；不自动发送消息。当前账号编号：{codex?.userId || "加载中"}</p>
      {canReceive && <>
        <h3>自动收信 · IMAP</h3>
        <label>收信邮箱<select aria-label="收信邮箱" value={id} onChange={e => setId(e.target.value)} disabled={busy}>
          <option value="">选择邮箱</option>{mailboxes.map(mailbox => <option key={mailbox.id} value={mailbox.id}>{mailbox.email} · {mailbox.status}</option>)}
        </select></label>
        {imap && <form className="ledgerFormV2" onSubmit={event => { event.preventDefault(); perform(async () => {
          const data = await request(`/mailboxes/${id}/imap`, { method: "PUT", body: imap });
          setImap({ ...data, password: "" }); setMessage("收信配置已保存。");
        }); }}>
          <label>IMAP 服务器<input required value={imap.host} onChange={e => setImap({ ...imap, host: e.target.value })}/></label>
          <label>收信用户名<input required value={imap.username} onChange={e => setImap({ ...imap, username: e.target.value })}/></label>
          <label>IMAP 授权码<input type="password" autoComplete="new-password" value={imap.password} onChange={e => setImap({ ...imap, password: e.target.value })}/></label>
          <span>TLS 993 · 授权码{imap.passwordStatus === "configured_local" ? "已保存" : "未配置"} · 状态 {imap.status}</span>
          <label><input type="checkbox" checked={imap.enabled} onChange={e => setImap({ ...imap, enabled: e.target.checked })}/>允许定时读取此邮箱INBOX并保存到平台，不自动回复</label>
          <label><input type="checkbox" checked={Boolean(imap.clearPassword)} onChange={e => setImap({ ...imap, clearPassword: e.target.checked })}/>清除已存收信授权码</label>
          <p className="lcHint">首次读取最近100个邮件UID。单封超过2MB跳过，不保存附件；不会改变原邮箱已读状态。凭据保存在部署此平台的电脑或服务器，不回显、不导出。</p>
          <div className="inlineActions"><button className="primaryButton" disabled={busy}>保存收信配置</button>
            <button className="secondaryButton" type="button" disabled={busy} onClick={() => perform(async () => {
              const data = await request(`/mailboxes/${id}/imap/test`, { method: "POST", body: {} });
              setImap({ ...data, password: "" }); setMessage("IMAP连接测试通过，未导入邮件。");
            })}>测试已保存的收信连接</button></div>
          <p>上次同步：{imap.lastSyncAt || "尚未同步"}</p>
        </form>}
      </>}
      {message && <p role="status">{message}</p>}
    </div>
  </section>;
}

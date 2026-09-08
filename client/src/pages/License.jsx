import { useEffect, useRef, useState } from "react";
import { Copy, RefreshCw, Upload } from "lucide-react";
import { request } from "../api.js";
import "./commercial.css";

const labels = { valid: "授权有效", not_installed: "尚未安装授权", expired: "授权已到期", invalid_signature: "签名无效", machine_mismatch: "机器不匹配", not_yet_valid: "尚未生效", public_key_missing: "缺少验证公钥", invalid_format: "格式错误", customer_mismatch: "客户不匹配" };
export function License({ onChanged, onLogout }) {
  const [status, setStatus] = useState(null), [logs, setLogs] = useState(null);
  const [code, setCode] = useState(""), [message, setMessage] = useState(""), [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef(null);
  async function load() {
    try { setStatus(await request("/license/status")); setLogs(await request("/license/logs")); }
    catch (err) { setError(err.message); }
  }
  useEffect(() => { load(); }, []);
  async function run(action) {
    setBusy(true); setMessage(""); setError("");
    try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function install(body) {
    await request("/license/install", { method: "POST", body });
    setCode(""); setMessage("授权已更新"); await load(); await onChanged();
  }
  return <section className="commercialView">
    <header className="viewHeading"><h2>账号与授权</h2><button type="button" className="secondaryButton" title="刷新授权状态" onClick={load}><RefreshCw size={16} /></button></header>
    {error && <p className="formError" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <dl className="licenseSummary">
      <div><dt>授权状态</dt><dd className={status?.valid ? "licenseValid" : "licenseInvalid"}>{labels[status?.status] || status?.status || "读取中"}</dd></div>
      <div><dt>客户</dt><dd>{status?.license?.customerName || "未绑定"}</dd></div>
      <div><dt>套餐</dt><dd>{{ explorer: "探客版", growth: "增长版", conversion: "转化版" }[status?.license?.plan] || "未授权"}</dd></div>
      <div><dt>有效期至</dt><dd>{status?.license ? status.license.expiresAt ? new Date(status.license.expiresAt).toLocaleString() : "永久" : "未授权"}</dd></div>
    </dl>
    <section className="commercialBand"><h3>本机授权</h3><p className="machineCode">{status?.machineCode}<button type="button" className="secondaryButton" title="复制机器码" aria-label="复制机器码" onClick={() => run(async () => { await navigator.clipboard.writeText(status.machineCode); setMessage("机器码已复制"); })}><Copy size={16} /></button></p>
      <form onSubmit={e => { e.preventDefault(); run(() => install({ activationCode: code.trim() })); }}>
        <label>激活码<textarea required value={code} onChange={e => setCode(e.target.value)} maxLength={16000} rows={3} /></label>
        <div className="commercialActions"><button className="primaryButton" type="submit" disabled={busy}>更新授权</button>
          <button type="button" className="secondaryButton" disabled={busy} onClick={() => fileInput.current?.click()}><Upload size={16} />导入授权文件</button>
          <input ref={fileInput} style={{ display: "none" }} aria-label="导入授权文件" type="file" accept=".json" disabled={busy} onChange={event => {
            const file = event.target.files?.[0]; event.target.value = "";
            if (file) run(async () => { if (file.size > 16000) throw new Error("授权文件过大"); await install({ document: JSON.parse(await file.text()) }); });
          }} /></div>
      </form>
    </section>
    <section className="commercialBand"><h3>修改客户密码</h3><form className="commercialForm" onSubmit={event => {
      event.preventDefault(); const values = Object.fromEntries(new FormData(event.currentTarget));
      run(async () => { if (values.password !== values.confirmPassword) throw new Error("两次新密码不一致"); await request("/auth/customer/password", { method: "POST", body: values }); onLogout(); });
    }}><label>当前密码<input name="currentPassword" type="password" required autoComplete="current-password" /></label>
      <label>新密码<input name="password" type="password" minLength={12} maxLength={72} required autoComplete="new-password" /></label>
      <label>确认新密码<input name="confirmPassword" type="password" minLength={12} maxLength={72} required autoComplete="new-password" /></label>
      <button className="primaryButton" type="submit" disabled={busy}>修改并重新登录</button></form></section>
    <section className="commercialBand"><h3>最近操作</h3><AuditTable logs={logs} /></section>
  </section>;
}

export function AuditTable({ logs }) {
  return <div className="commercialTable"><table><thead><tr><th>时间</th><th>操作</th><th>结果</th></tr></thead><tbody>
    {(logs?.operations || []).map(row => <tr key={row.id}><td>{new Date(row.created_at).toLocaleString()}</td><td>{row.action}</td><td>{row.status_code}</td></tr>)}
    {(logs?.activations || []).map(row => <tr key={row.id}><td>{new Date(row.created_at).toLocaleString()}</td><td>授权 {row.license_id}</td><td>{row.result}</td></tr>)}
    {!logs?.operations?.length && !logs?.activations?.length && <tr><td colSpan={3}>暂无记录</td></tr>}
  </tbody></table></div>;
}

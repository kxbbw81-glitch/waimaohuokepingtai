import { useEffect, useState } from "react";
import { Download, Copy } from "lucide-react";
import { request } from "../api.js";
import { AuditTable } from "../pages/License.jsx";

export function AdminLicenses({ plans }) {
  const [customers, setCustomers] = useState([]), [issuances, setIssuances] = useState([]), [logs, setLogs] = useState(null);
  const [result, setResult] = useState(null), [error, setError] = useState(""), [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false), [permanent, setPermanent] = useState(false);
  async function load() { setCustomers(await request("/admin/licenses/customers")); setIssuances(await request("/admin/licenses/issuances")); setLogs(await request("/admin/audit-logs")); }
  useEffect(() => { load().catch(err => setError(err.message)); }, []);
  async function run(action) { setBusy(true); setError(""); setMessage(""); try { await action(); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  function download(document) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(document, null, 2)], { type: "application/json" }));
    const link = documentElement(url); link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function documentElement(url) { const link = window.document.createElement("a"); link.href = url; link.download = "license.json"; return link; }
  return <div className="commercialView">
    {error && <p className="formError" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <section className="commercialBand"><h3>新增授权客户</h3><form className="commercialForm" onSubmit={e => {
      e.preventDefault(); const form = e.currentTarget, body = Object.fromEntries(new FormData(form));
      run(async () => { await request("/admin/licenses/customers", { method: "POST", body }); form.reset(); setMessage("客户已添加"); });
    }}><label>客户名称<input name="name" required maxLength={120} /></label><label>联系邮箱<input type="email" name="email" required /></label><label>备注<input name="note" maxLength={1000} /></label><button className="primaryButton" disabled={busy}>添加客户</button></form></section>
    <section className="commercialBand"><h3>签发 / 续期 / 换机</h3><form className="commercialForm" onSubmit={e => {
      e.preventDefault(); const values = Object.fromEntries(new FormData(e.currentTarget));
      run(async () => { setResult(await request(`/admin/licenses/customers/${values.customerId}/issue`, { method: "POST", body: { plan: values.plan, machineCode: values.machineCode, expiresAt: permanent ? null : new Date(values.expiresAt).toISOString() } })); });
    }}><label>客户<select name="customerId" aria-label="客户" required><option value="">选择客户</option>{customers.map(c => <option value={c.id} key={c.id}>{c.name} · {c.customer_code}</option>)}</select></label>
      <label>授权套餐<select name="plan" aria-label="授权套餐">{(Array.isArray(plans) ? plans : Object.values(plans || {})).map(p => <option key={p.key} value={p.key}>{p.name} · ¥{p.price}</option>)}</select></label>
      <label>目标机器码<input name="machineCode" required pattern="MCH-[A-Z0-9-]{16,64}" /></label>
      <label>到期时间<input type="datetime-local" name="expiresAt" required={!permanent} disabled={permanent} /></label>
      <label className="commercialCheck"><input type="checkbox" checked={permanent} onChange={e => setPermanent(e.target.checked)} />永久授权</label>
      <button className="primaryButton" disabled={busy || !customers.length}>签发授权</button></form>
      {result && <div className="commercialActions"><strong>{result.document.payload.customerName} · {result.document.payload.licenseId}</strong><button type="button" className="secondaryButton" onClick={() => download(result.document)}><Download size={16} />下载 license.json</button><button type="button" className="secondaryButton" onClick={() => run(async () => { await navigator.clipboard.writeText(result.activationCode); setMessage("激活码已复制"); })}><Copy size={16} />复制激活码</button></div>}
    </section>
    <section className="commercialBand"><h3>签发记录</h3><div className="commercialTable"><table><thead><tr><th>客户编号</th><th>套餐</th><th>机器码</th><th>到期</th><th>授权</th></tr></thead><tbody>{issuances.map(row => <tr key={row.id}><td>{JSON.parse(row.license_json).payload.customerCode}</td><td>{row.plan_key}</td><td>{row.machine_code}</td><td>{row.expires_at || "永久"}</td><td><button type="button" className="secondaryButton" title="下载授权文件" onClick={() => download(JSON.parse(row.license_json))}><Download size={16} /></button></td></tr>)}</tbody></table></div></section>
    <section className="commercialBand"><h3>管理员操作与授权日志</h3><AuditTable logs={logs} /></section>
  </div>;
}

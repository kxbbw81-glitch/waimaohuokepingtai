import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, X, RefreshCw, Ban, ChevronLeft, ChevronRight } from "lucide-react";
import { request } from "../api.js";
import { requestId } from "../utils/requestId.js";

const money = (cents) => new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" }).format(cents / 100);
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }

export function AdminFinance({ users, plans }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const customers = users.filter((user) => user.role !== "admin");
  async function load() {
    try { setData(await request("/admin/finance")); }
    catch (err) { setError(err.message); }
  }
  useEffect(() => { load(); }, []);

  function update(patch) { setForm({ ...form, ...patch, requestId: requestId() }); }
  async function save(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(form.amount)) throw new Error("实收金额最多两位小数。");
      const [yuan, cents = ""] = form.amount.split(".");
      const amountCents = Number(yuan) * 100 + Number(cents.padEnd(2, "0"));
      await request("/admin/finance/receipts", { method: "POST", body: { requestId: form.requestId, userId: form.userId, planKey: form.planKey, amountCents, receivedDate: form.receivedDate, note: form.note } });
      setForm(null); setPage(0); setMessage("收款已登记，财务汇总已更新。"); await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function voidReceipt() {
    setBusy(true); setError("");
    try {
      await request(`/admin/finance/receipts/${voiding.id}/void`, { method: "POST", body: {} });
      setVoiding(null); setMessage("记录已作废，已从实收汇总中扣除。"); await load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (!data) return <section>{error ? <p role="alert">{error}<button className="secondaryButton" onClick={load}>重试</button></p> : <p>正在读取财务汇总…</p>}</section>;
  const pages = Math.max(1, Math.ceil(data.receipts.length / 10));
  const current = Math.min(page, pages - 1);
  return <section className="adminSection" aria-label="财务汇总">
    <div className="adminToolbar"><h3>财务汇总</h3><span className="mutedCopy">人民币 · 累计记录</span>
      <button className="secondaryButton adminAction" disabled={busy || !customers.length} onClick={() => { setError(""); setForm({ requestId: requestId(), userId: "", planKey: plans[0].key, amount: String(plans[0].price), receivedDate: today(), note: "" }); }}><Plus size={15} />登记收款</button>
      <button className="iconButton" aria-label="刷新财务" title="刷新财务" onClick={load}><RefreshCw size={16} /></button>
    </div>
    <div className="adminFinanceStats"><div><span>累计实收（手工登记）</span><strong>{money(data.totals.receivedCents)}</strong></div><div><span>已登记付费客户</span><strong>{data.totals.paidCustomers} 位</strong></div><div><span>未登记收款客户</span><strong>{data.totals.unrecordedCustomers} 位</strong></div><div><span>有效收款记录</span><strong>{data.totals.receiptCount} 笔</strong></div></div>
    <p className="mutedCopy">套餐为一次性买断。免费体验及仅变更套餐不计收入；实收以已核对到账的手工记录为准，不自动调整客户权限。</p>
    {message && <p className="saveToast" role="status">{message}</p>}{error && !form && !voiding && <p className="formError" role="alert">{error}</p>}
    <div className="adminDataScroll"><table className="adminDataTable"><thead><tr><th>版本</th><th>套餐标价</th><th>当前分配（含体验）</th><th>购买该版客户</th><th>收款笔数</th><th>实收金额</th></tr></thead><tbody>{data.plans.map((plan) => <tr key={plan.key}><td><strong>{plan.name}</strong></td><td>{money(plan.priceCents)}</td><td>{plan.assignedUsers} 位</td><td>{plan.purchasingUsers} 位</td><td>{plan.receiptCount} 笔</td><td>{money(plan.receivedCents)}</td></tr>)}</tbody></table></div>
    <p className="mutedCopy">购买多个版本的客户会分别出现在对应版本中，顶部付费客户总数按客户去重。</p>
    <h3 className="adminSubheading">收款明细</h3>
    <div className="adminDataScroll"><table className="adminDataTable"><thead><tr><th>收款日期</th><th>客户编号</th><th>购买版本</th><th>实收金额</th><th>备注</th><th>状态 / 操作</th></tr></thead><tbody>{data.receipts.slice(current * 10, (current + 1) * 10).map((receipt) => <tr key={receipt.id}><td>{receipt.received_date}</td><td>{receipt.customerCode}</td><td>{receipt.plan_name}</td><td>{money(receipt.amount_cents)}</td><td>{receipt.note || "无"}</td><td>{receipt.status === "void" ? "已作废" : <button className="secondaryButton adminAction" disabled={busy} onClick={() => { setError(""); setVoiding(receipt); }}><Ban size={14} />作废</button>}</td></tr>)}</tbody></table>{!data.receipts.length && <p className="mutedCopy">暂无收款记录。免费体验用户不会自动产生收入。</p>}</div>
    <div className="adminPager"><span>第 {current + 1} / {pages} 页</span><button className="iconButton" aria-label="上一页收款" title="上一页" disabled={current === 0} onClick={() => setPage(current - 1)}><ChevronLeft size={16} /></button><button className="iconButton" aria-label="下一页收款" title="下一页" disabled={current === pages - 1} onClick={() => setPage(current + 1)}><ChevronRight size={16} /></button></div>
    {form && createPortal(<div className="dialogBackdrop"><form className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="receipt-title" onSubmit={save}>
      <button type="button" className="dialogClose" aria-label="关闭收款登记" disabled={busy} onClick={() => setForm(null)}><X size={18} /></button><h3 id="receipt-title">登记实际收款</h3>
      <label>客户<select aria-label="客户" required disabled={busy} value={form.userId} onChange={(e) => { const user = customers.find((u) => u.id === e.target.value); const plan = plans.find((p) => p.key === user?.plan.key) || plans[0]; update({ userId: e.target.value, planKey: plan.key, amount: String(plan.price) }); }}><option value="">请选择客户</option>{customers.map((user) => <option key={user.id} value={user.id}>{user.trial?.guest_id || user.experienceCode}{user.email ? ` · ${user.email}` : ""}</option>)}</select></label>
      <label>购买版本<select aria-label="购买版本" disabled={busy} value={form.planKey} onChange={(e) => update({ planKey: e.target.value, amount: String(plans.find((p) => p.key === e.target.value).price) })}>{plans.map((plan) => <option key={plan.key} value={plan.key}>{plan.name} · 标价 ¥{plan.price}</option>)}</select></label>
      <label>实收金额（元）<input required type="number" min="0.01" max="1000000" step="0.01" disabled={busy} value={form.amount} onChange={(e) => update({ amount: e.target.value })} /></label>
      <label>收款日期<input required type="date" disabled={busy} value={form.receivedDate} onChange={(e) => update({ receivedDate: e.target.value })} /></label>
      <label>备注<input maxLength={500} disabled={busy} value={form.note} onChange={(e) => update({ note: e.target.value })} placeholder="客户名称、收款渠道或优惠说明" /></label>
      <label className="adminCheck"><input required type="checkbox" disabled={busy} />已核对实际到账金额</label>
      {error && <p className="formError" role="alert">{error}</p>}<button className="primaryButton" disabled={busy}>{busy ? "正在登记…" : "确认登记"}</button>
    </form></div>, document.body)}
    {voiding && createPortal(<div className="dialogBackdrop"><section className="adminActionDialog" role="dialog" aria-modal="true" aria-labelledby="void-title"><h3 id="void-title">作废收款记录</h3><p>{voiding.customerCode} · {voiding.plan_name} · {money(voiding.amount_cents)}</p><p>作废后不再计入实收汇总，原记录保留。此操作不会向客户退款。</p>{error && <p className="formError" role="alert">{error}</p>}<div className="adminToolbar"><button className="secondaryButton" disabled={busy} onClick={() => setVoiding(null)}>取消</button><button className="primaryButton" disabled={busy} onClick={voidReceipt}>{busy ? "正在作废…" : "确认作废"}</button></div></section></div>, document.body)}
  </section>;
}

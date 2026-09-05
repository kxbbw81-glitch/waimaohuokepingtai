import { useEffect, useState } from "react";
import { request } from "../api.js";

// 客户台账：全套餐可用（页面内升级）——容量配额在服务层校验，超限返回 UPGRADE_REQUIRED。
export function Ledger({ plan, onError }) {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ company: "", country: "", website: "", contactEmail: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const quotas = plan?.quotas || {};
  const limit = quotas.customerLedgerLimit;

  async function load() {
    try {
      const data = await request("/customer-ledger");
      setCustomers(data.customers || []);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => { load(); }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await request("/customer-ledger", { method: "POST", body: form });
      setForm({ company: "", country: "", website: "", contactEmail: "" });
      setMessage("已新增客户台账记录。");
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">CUSTOMER LEDGER · 页面内升级</p><h2>客户台账</h2><p>评分与跟进沉淀为可持续经营的客户资产；容量随套餐提升。</p></div>
        <span className="panelStatus">容量：{customers.length} / {limit === null || limit === undefined ? "不限量" : limit}</span>
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <form className="ledgerForm" onSubmit={submit}>
            <input required placeholder="公司名称 *" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            <input required placeholder="国家 / 地区 *" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
            <input placeholder="官网" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
            <input placeholder="公开商务邮箱" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
            <button className="primaryButton" type="submit">新增客户</button>
          </form>
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
          <div className="leadMiniList">
            {customers.length ? customers.slice(0, 20).map((customer) => (
              <article className="wbCustomer" key={customer.id}>
                <div><strong>{customer.company}</strong><span>{customer.country} · {customer.stage} · {customer.grade} 级{customer.contactEmail ? ` · ${customer.contactEmail}` : ""}</span></div>
                <b>{customer.fitScore}</b>
              </article>
            )) : <p className="mutedCopy">台账为空。开发任务完成核验后，高匹配线索会自动沉淀到这里。</p>}
          </div>
          {limit !== null && limit !== undefined && customers.length >= limit && (
            <p className="formError">台账已达当前套餐上限（{limit} 条）。升级套餐可获得更大容量。</p>
          )}
        </div>
      </section>
    </section>
  );
}

import { useEffect, useState } from "react";
import { request } from "../api.js";

// 客户台账（页面内升级）：用量条 + 台账表格 + 容量说明条；容量配额在服务层强制。
export function Ledger({ plan, onError }) {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ company: "", country: "", website: "", contactEmail: "" });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const quotas = plan?.quotas || {};
  const limit = quotas.customerLedgerLimit;
  const today = new Date().toISOString().slice(0, 10);
  const addedToday = customers.filter((customer) => String(customer.createdAt).slice(0, 10) === today).length;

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
        <div><p className="eyebrow">CUSTOMER LEDGER · 页面内升级</p><h2>客户台账</h2><p>评分与跟进沉淀为可持续经营的客户资产；容量随套餐提升（探客 500 / 增长 5,000 / 转化不限）。</p></div>
      </div>

      <div className="usageStrip">
        <span className="usageChip">台账容量 <b>{customers.length} / {limit === null || limit === undefined ? "不限量" : limit}</b></span>
        <span className="usageChip">本月新增 <b>{addedToday}</b></span>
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

          <table className="leadTable" style={{ marginTop: 10 }}>
            <thead><tr><th>客户</th><th>国家</th><th>阶段</th><th>下次动作</th><th>评分</th></tr></thead>
            <tbody>
              {customers.slice(0, 30).map((customer) => (
                <tr key={customer.id}>
                  <td><b>{customer.company}</b>{customer.contactEmail ? <span className="countryCell" style={{ display: "block" }}>{customer.contactEmail}</span> : null}</td>
                  <td className="countryCell">{customer.country}</td>
                  <td>{customer.stage}</td>
                  <td className="countryCell">{customer.nextAction || "—"}</td>
                  <td><span className={`score ${Number(customer.fitScore) >= 80 ? "a" : "b"}`}>{customer.fitScore}</span></td>
                </tr>
              ))}
              {!customers.length && <tr><td colSpan={5}><p className="mutedCopy">台账为空。开发任务完成核验后，高匹配线索会自动沉淀到这里。</p></td></tr>}
            </tbody>
          </table>

          <div className={`gateRow ${limit === null || limit === undefined ? "unlocked" : ""}`}>
            <span><b>台账容量</b>：探客版 500 条、增长版 5,000 条、转化版不限量；评分进入台账为增长版起能力。</span>
            {limit !== null && limit !== undefined && (
              <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "growth", requiredPlanName: "增长版" }, message: "更大台账容量需要升级套餐。" })} type="button">升级增长版 →</button>
            )}
          </div>
        </div>
      </section>
    </section>
  );
}

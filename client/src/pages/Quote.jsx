import { useState } from "react";

// 外贸报价：增长版基础报价单（模板 + 人工核价）；转化版额外解锁高级报价提示。
export function Quote({ plan, leads }) {
  const features = plan?.features || {};
  const [form, setForm] = useState({ customer: "", product: "", quantity: 1000, unitPrice: "", currency: "USD", terms: "FOB" });
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");

  function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.customer || !form.product || !form.unitPrice) {
      setError("请填写客户、产品和单价。");
      return;
    }
    const total = Number(form.quantity) * Number(form.unitPrice);
    setQuote({
      customer: form.customer,
      lines: [
        `Product: ${form.product}`,
        `Quantity: ${Number(form.quantity).toLocaleString()} pcs`,
        `Unit price: ${form.currency} ${Number(form.unitPrice).toFixed(2)} (${form.terms})`,
        `Total: ${form.currency} ${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `Validity: 30 days from quotation date`,
        `Payment: 30% T/T deposit, 70% balance against B/L copy`,
        `Delivery: 25–35 days after deposit and artwork confirmation`
      ],
      note: "基础报价单（模板 + 人工核价）。发送前请人工复核价格与条款。"
    });
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">QUOTATION · 增长版模块</p><h2>外贸报价</h2><p>基础报价单为模板 + 人工核价；高级报价（AI 核价、成本利润测算、多币种、条款合规）为转化版能力。</p></div>
      </div>
      <section className="modulePanel">
        <div className="panelBody">
          <form className="ledgerForm" onSubmit={submit}>
            <input list="quoteCustomers" placeholder="客户名称 *" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} />
            <datalist id="quoteCustomers">{leads.map((lead) => <option key={lead.id} value={lead.company} />)}</datalist>
            <input placeholder="产品 *" value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} />
            <input type="number" min="1" placeholder="数量" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <input type="number" step="0.01" placeholder="单价 *" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />
            <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              <option>USD</option><option>EUR</option><option>CNY</option>
            </select>
            <select value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })}>
              <option>FOB</option><option>CIF</option><option>EXW</option>
            </select>
            <button className="primaryButton" type="submit">生成报价单</button>
          </form>
          {error && <p className="formError">{error}</p>}

          {quote && (
            <div className="quoteDraft">
              <h3>报价单草稿 · {quote.customer}</h3>
              <ul>{quote.lines.map((line) => <li key={line}>{line}</li>)}</ul>
              <p className="qcTagline">{quote.note}</p>
              <button className="secondaryButton" type="button" onClick={() => navigator.clipboard?.writeText(quote.lines.join("\n"))}>复制报价单</button>
            </div>
          )}

          <div className={`gateRow ${features.quote_advanced ? "unlocked" : ""}`}>
            <span><b>外贸报价属于增长版模块</b>：探客版不开放；高级报价（AI 自动核价、成本利润测算、多币种、条款合规）为转化版能力。</span>
            {!features.quote_advanced && <button className="upBtn" onClick={() => alert("高级报价属于转化版：预约升级演示后由管理员分配套餐。")} type="button">升级转化版 →</button>}
          </div>
        </div>
      </section>
    </section>
  );
}

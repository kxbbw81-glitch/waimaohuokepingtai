import { useState } from "react";

const CURRENCIES = { USD: 1, EUR: 0.92, CNY: 7.15, JPY: 151 };

// 外贸报价（增长版模块）：基础报价单 = 模板 + 人工核价；高级报价（AI 核价/成本利润/多币种/合规）为转化版。
export function Quote({ plan, leads }) {
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const advancedOn = isAdmin || features.quote_advanced;
  const [builderOpen, setBuilderOpen] = useState(false);
  const [form, setForm] = useState({
    customer: "", product: "", quantity: 1000, unitPrice: "",
    currency: "USD", terms: "FOB",
    costPrice: "", margin: 25, targetCurrency: "USD", rate: 1
  });
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState("");

  const quantity = Number(form.quantity) || 0;
  const unitPrice = Number(form.unitPrice) || 0;
  const costPrice = Number(form.costPrice) || 0;
  const margin = Number(form.margin) || 0;
  const advancedPrice = costPrice > 0 && margin >= 0 ? costPrice * (1 + margin / 100) : 0;
  const converted = advancedPrice * (CURRENCIES[form.targetCurrency] || 1) / (CURRENCIES[form.currency] || 1);

  function generate(event) {
    event.preventDefault();
    setError("");
    if (!form.customer || !form.product || (!unitPrice && !advancedPrice)) {
      setError("请填写客户、产品与价格（高级模式填成本价+利润率即可自动核价）。");
      return;
    }
    const finalUnit = advancedPrice > 0 ? Number(advancedPrice.toFixed(2)) : unitPrice;
    const total = quantity * finalUnit;
    const compliance = advancedOn
      ? [
          "付款方式：30% T/T 定金，70% 凭提单副本支付",
          "价格有效期：自报价日起 30 天",
          "交期：收到定金与包装确认后 25–35 天",
          "质量标准：按确认样与 AQL 2.5 抽检标准",
          "合规提示：出口报关与目的国认证（CE/FCC 等）由双方按条款约定"
        ]
      : ["付款方式：30% T/T 定金，70% 凭提单副本支付", "价格有效期：30 天"];
    setQuote({
      customer: form.customer,
      currency: form.currency,
      lines: [
        `Product: ${form.product}`,
        `Quantity: ${quantity.toLocaleString()} pcs`,
        `Unit price: ${form.currency} ${finalUnit.toFixed(2)} (${form.terms})`,
        `Total amount: ${form.currency} ${total.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        ...(advancedOn && advancedPrice > 0 && form.targetCurrency !== form.currency
          ? [`Reference in ${form.targetCurrency}: ${(total * (CURRENCIES[form.targetCurrency] || 1) / (CURRENCIES[form.currency] || 1)).toLocaleString(undefined, { maximumFractionDigits: 2 })} (汇率按 ${form.rate || 1} 估算，以银行牌价为准)`]
          : []),
        ...compliance
      ],
      note: advancedOn
        ? "高级报价：成本利润测算 + 多币种参考 + 条款合规清单已自动生成，发送前请人工复核。"
        : "基础报价单（模板 + 人工核价）。发送前请人工复核价格与条款。"
    });
  }

  function buildQuote(event) {
    return generate(event);
  }

  if (!isAdmin && !features.quote_basic) return <section className="emptyState"><h2>外贸报价</h2><p>此功能需增长版授权。当前套餐不能生成报价。</p></section>;

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">QUOTATION · 增长版模块</p><h2>外贸报价</h2><p>基础报价单：模板 + 人工核价；高级报价：AI 自动核价、成本利润测算、多币种、条款合规。</p></div>
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className={`exportCard ${builderOpen && !quote ? "isPicked" : ""}`}>
              <strong>① 基础报价单</strong>
              <small>模板 + 人工核价，生成可发送的报价单草稿（增长版起可用）。</small>
              <button className="go" onClick={() => { setBuilderOpen(true); setQuote(null); }} type="button">新建报价单</button>
            </div>
            <div className={`exportCard ${advancedOn ? "" : "isLockedCard"}`}>
              <strong>② 高级报价</strong>
              <small>AI 自动核价、成本利润测算、多币种换算、条款合规清单。</small>
              {advancedOn
                ? <button className="go" onClick={() => { setBuilderOpen(true); }} type="button">AI 核价</button>
                : <button className="lockTag" onClick={() => alert("高级报价属于转化版能力：预约升级演示后由管理员分配套餐。")} type="button">🔒 转化版</button>}
            </div>
          </div>

          <div className={`gateRow ${features.quote_basic || isAdmin ? "unlocked" : ""}`}>
            <span><b>外贸报价属于增长版模块</b>：探客版不开放；高级报价（AI 自动核价 / 成本利润测算 / 多币种 / 条款合规）为转化版能力。</span>
            {!features.quote_basic && !isAdmin && <button className="upBtn" onClick={() => alert("外贸报价属于增长版模块：预约升级演示后由管理员分配套餐。")} type="button">升级增长版 →</button>}
          </div>

          {builderOpen && (
            <form className="ledgerFormV2" style={{ marginTop: 14 }} onSubmit={buildQuote}>
              <label><span>客户名称 *（可从台账选择）</span>
                <input list="quoteCustomers" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="输入或选择客户" />
                <datalist id="quoteCustomers">{leads.map((lead) => <option key={lead.id} value={lead.company} />)}</datalist>
              </label>
              <label><span>产品 *</span><input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} placeholder="产品名称 / 型号" /></label>
              <label><span>数量（pcs）</span><input type="number" min="1" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></label>
              {advancedOn && (
                <>
                  <label><span>成本价（AI 核价基准）</span><input type="number" step="0.01" min="0" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} placeholder="单件成本" /></label>
                  <label><span>目标利润率（%）</span><input type="number" step="1" min="0" value={form.margin} onChange={(e) => setForm({ ...form, margin: e.target.value })} /></label>
                </>
              )}
              <label><span>{advancedOn && advancedPrice > 0 ? `建议售价（成本×${100 + margin}%）` : "单价 *"} {form.currency}</span>
                <input type="number" step="0.01" value={advancedPrice > 0 ? advancedPrice.toFixed(2) : form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} />
              </label>
              <label><span>币种</span>
                <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                  {Object.keys(CURRENCIES).map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label><span>贸易条款</span>
                <select value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })}>
                  <option>FOB</option><option>CIF</option><option>EXW</option><option>DDP</option>
                </select>
              </label>
              {advancedOn && (
                <>
                  <label><span>参考币种（换算）</span>
                    <select value={form.targetCurrency} onChange={(e) => setForm({ ...form, targetCurrency: e.target.value })}>
                      {Object.keys(CURRENCIES).map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </label>
                  <label><span>目标币种总额（自动换算）</span>
                    <input readOnly value={advancedPrice > 0 ? `${form.targetCurrency} ${(quantity * converted).toLocaleString(undefined, { maximumFractionDigits: 2 })}` : "—"} />
                  </label>
                </>
              )}
              <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center" }}>
                <button className="primaryButton" type="submit">生成报价单草稿</button>
                <span className="ghostLink">发送前必须人工复核价格与条款。</span>
              </div>
            </form>
          )}

          {quote && (
            <div className="quoteDraft">
              <h3>报价单草稿 · {quote.customer}</h3>
              <ul>{quote.lines.map((line) => <li key={line}>{line}</li>)}</ul>
              <p className="qcTagline">{quote.note}</p>
              <button className="secondaryButton" type="button" onClick={() => navigator.clipboard?.writeText(quote.lines.join("\n"))}>复制报价单</button>
            </div>
          )}
        </div>
      </section>
    </section>
  );
}

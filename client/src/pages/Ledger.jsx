import { useEffect, useState } from "react";
import { request } from "../api.js";

const STAGES = ["新线索", "已筛选", "待开发", "已联系", "已回复", "已报价", "已成交"];

function stageClass(stage) {
  return {
    新线索: "stageNew",
    已筛选: "stageNew",
    待开发: "stageNew",
    已联系: "stageTouch",
    已回复: "stageTouch",
    已报价: "stageQuote",
    已成交: "stageWin"
  }[stage] || "stageNew";
}

const EMPTY_FORM = {
  customerCode: "", company: "", country: "", website: "", contactEmail: "",
  contactName: "", contactPhone: "", notes: "", grade: "", fitScore: "", confidenceScore: ""
};

// 客户台账（页面内升级）：编码带入（CUS-XXXXXX 自动带出线索信息）+ 客户档案卡片 + 沟通日志。
// 容量配额在服务层强制（探客 500 / 增长 5,000 / 转化不限），同名返回 409 友好提示。
export function Ledger({ plan, onError }) {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [keyword, setKeyword] = useState("");
  const [stage, setStage] = useState("all");
  const [sortBy, setSortBy] = useState("fitScore");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [logs, setLogs] = useState({});
  const [logDraft, setLogDraft] = useState({});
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

  async function bringByCode() {
    setError("");
    if (!form.customerCode.trim()) { setError("请先输入客户编码（形如 CUS-A1B2C3）"); return; }
    try {
      const data = await request(`/leads/code/${encodeURIComponent(form.customerCode.trim())}`);
      if (data.alreadyInLedger) {
        setMessage(`该编码客户「${data.customer.company}」已在台账中，无需重复添加。`);
        return;
      }
      setForm((current) => ({
        ...current,
        company: data.lead.company,
        country: data.lead.country,
        website: data.lead.website,
        grade: data.lead.grade,
        fitScore: data.lead.fitScore,
        confidenceScore: data.lead.confidenceScore
      }));
      setMessage(`已带入「${data.lead.company}」线索信息，请补充对接人后提交。`);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await request("/customer-ledger", { method: "POST", body: form });
      const companyName = form.company;
      setForm({ ...EMPTY_FORM });
      setMessage(`「${companyName}」已加入客户台账${form.customerCode ? "（编码已保留，可追溯线索）" : ""}。`);
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function loadLogs(customerId) {
    try {
      const data = await request(`/customer-ledger/${customerId}/logs`);
      setLogs((current) => ({ ...current, [customerId]: data.logs || [] }));
    } catch (err) {
      onError?.(err);
    }
  }

  async function addLog(customer) {
    const content = (logDraft[customer.id] || "").trim();
    if (!content) return;
    setError("");
    try {
      await request(`/customer-ledger/${customer.id}/logs`, { method: "POST", body: { content } });
      setLogDraft((current) => ({ ...current, [customer.id]: "" }));
      loadLogs(customer.id);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function removeLog(customerId, logId) {
    try {
      await request(`/customer-ledger/logs/${logId}`, { method: "DELETE" });
      loadLogs(customerId);
    } catch (err) {
      onError?.(err);
    }
  }

  const visible = customers
    .filter((customer) => stage === "all" || customer.stage === stage)
    .filter((customer) => !keyword.trim() || `${customer.company} ${customer.country} ${customer.customerCode || ""} ${customer.contactEmail || ""}`.toLowerCase().includes(keyword.trim().toLowerCase()))
    .sort((a, b) => (sortBy === "fitScore" ? b.fitScore - a.fitScore : String(b.createdAt).localeCompare(String(a.createdAt))));

  const capacityPct = limit === null || limit === undefined ? 100 : Math.min(100, (customers.length / limit) * 100);

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">CUSTOMER LEDGER · 页面内升级</p><h2>客户台账</h2><p>评分与跟进沉淀为可持续经营的客户资产：每个客户有唯一编码（CUS-XXXXXX），线索可凭编码一键带入；沟通日志完整留存。</p></div>
      </div>

      <div className="usageStrip">
        <span className="usageChip">台账容量 <b>{customers.length} / {limit === null || limit === undefined ? "不限量" : limit}</b></span>
        <span className="usageChip">今日新增 <b>{addedToday}</b></span>
        <span className="usageChip">容量口径 <b>探客 500 · 增长 5,000 · 转化不限</b></span>
      </div>

      <section className="modulePanel">
        <div className="panelHead">
          <div><p className="eyebrow">CAPACITY</p><h2>容量使用</h2></div>
          <span className="panelStatus">{limit === null || limit === undefined ? "转化版 · 不限量" : `${customers.length} / ${limit} 条（${plan?.name || "探客版"}）`}</span>
        </div>
        <div className="panelBody">
          <div className="quotaTrack" style={{ height: 10 }}><span style={{ width: `${capacityPct}%` }} /></div>
          <div className="gateRow unlocked" style={{ marginTop: 12 }}>
            <span><b>容量</b>：探客版 500 条、增长版 5,000 条、转化版不限量。同名客户只保留一条；输入线索客户编码可自动带入公司信息。</span>
          </div>
        </div>
      </section>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelHead">
          <div><p className="eyebrow">NEW ENTRY · 支持编码带入</p><h2>新增客户</h2></div>
        </div>
        <div className="panelBody">
          <form className="ledgerForm ledgerFormV2" onSubmit={submit}>
            <label className="codeField">
              <span>客户编码（输入后点「带入」）</span>
              <div style={{ display: "flex", gap: 8 }}>
                <input placeholder="CUS-A1B2C3" value={form.customerCode} onChange={(e) => setForm({ ...form, customerCode: e.target.value })} />
                <button className="miniBtn" style={{ flex: "none", padding: "0 14px" }} onClick={bringByCode} type="button">带入 →</button>
              </div>
            </label>
            <label><span>公司名称 *（编码带入或手工填写）</span><input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></label>
            <label><span>国家 / 地区</span><input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} /></label>
            <label><span>对接人</span><input placeholder="客户方联系人姓名" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} /></label>
            <label><span>联系方式（电话/WhatsApp）</span><input placeholder="+86 / +971…" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} /></label>
            <label><span>官网</span><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
            <label><span>公开商务邮箱</span><input value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></label>
            {form.fitScore !== "" && (
              <label><span>带入的评分</span>
                <input value={`${form.grade} 级 · 匹配 ${form.fitScore} · 可信 ${form.confidenceScore}`} readOnly />
              </label>
            )}
            <label style={{ gridColumn: "1 / -1" }}><span>备注</span>
              <textarea rows={2} placeholder="客户偏好、谈判要点、注意事项…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <div style={{ gridColumn: "1 / -1" }}>
              <button className="primaryButton" type="submit">加入台账</button>
            </div>
          </form>
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
        </div>
      </section>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelHead">
          <div><p className="eyebrow">PORTFOLIO</p><h2>客户资产</h2></div>
          <div className="ledgerFilters">
            <input placeholder="搜索公司 / 编码 / 国家 / 邮箱" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
            <select value={stage} onChange={(e) => setStage(e.target.value)}>
              <option value="all">全部阶段</option>
              {STAGES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="fitScore">按评分排序</option>
              <option value="createdAt">按加入时间排序</option>
            </select>
          </div>
        </div>
        <div className="panelBody">
          {visible.length ? (
            <div className="leadCards">
              {visible.map((customer, index) => {
                const customerLogs = logs[customer.id];
                return (
                  <article className="leadCard" key={customer.id}>
                    <header className="lcHead">
                      <span className="lcNum">{String(index + 1).padStart(2, "0")}</span>
                      <div className="lcTitle">
                        <span className="lcLoc">
                          {customer.country} · 加入于 {String(customer.createdAt).slice(0, 10)}
                          {customer.customerCode ? (
                            <span
                              className="codeChip mono"
                              title="点击复制客户编码"
                              onClick={() => navigator.clipboard?.writeText(customer.customerCode)}
                            >
                              {customer.customerCode} ⧉
                            </span>
                          ) : null}
                        </span>
                        <h3>{customer.company}</h3>
                        {customer.notes ? <p className="lcIntro">备注：{customer.notes}</p> : null}
                      </div>
                      <div className="lcScores">
                        <span className={`stageChip ${stageClass(customer.stage)}`}>{customer.stage}</span>
                        <span className="scoreBadge">评分 <b>{customer.fitScore}</b></span>
                      </div>
                    </header>
                    <div className="lcBody ledgerBody">
                      <section className="lcCell">
                        <h4>客户档案</h4>
                        <p>等级 <b style={{ color: "var(--accent-strong)" }}>{customer.grade} 级</b> · 可信度 {customer.confidenceScore}</p>
                        {customer.contactName ? <p>对接人：{customer.contactName}</p> : null}
                        {customer.contactPhone ? <p>联系方式：{customer.contactPhone}</p> : null}
                      </section>
                      <section className="lcCell">
                        <h4>联系方式</h4>
                        {customer.contactEmail ? <p>邮箱：{customer.contactEmail}</p> : <p className="lcHint">公开商务邮箱：待核验</p>}
                        {customer.website
                          ? <div className="lcSources"><a href={customer.website} target="_blank" rel="noreferrer">企业官网</a></div>
                          : <p className="lcHint">官网：待补充</p>}
                      </section>
                      <section className="lcCell">
                        <h4>沟通日志</h4>
                        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                          <input
                            style={{ flex: 1, minHeight: 32, padding: "0 9px", border: "1px solid var(--line-strong)", borderRadius: 5, fontSize: 12 }}
                            placeholder="记录一次沟通…"
                            value={logDraft[customer.id] || ""}
                            onChange={(e) => setLogDraft((current) => ({ ...current, [customer.id]: e.target.value }))}
                            onKeyDown={(e) => { if (e.key === "Enter") addLog(customer); }}
                          />
                          <button className="miniBtn" onClick={() => addLog(customer)} type="button">记一笔</button>
                        </div>
                        {customerLogs ? (
                          customerLogs.length ? (
                            <div className="logTimeline">
                              {customerLogs.map((log) => (
                                <div className="logItem" key={log.id}>
                                  <small>{String(log.createdAt).slice(0, 16).replace("T", " ")}</small>
                                  <span>{log.content}</span>
                                  <button className="logDelete" onClick={() => removeLog(customer.id, log.id)} type="button">删除</button>
                                </div>
                              ))}
                            </div>
                          ) : <p className="lcHint">暂无沟通记录。每次电话/邮件/拜访后记一笔，形成客户时间线。</p>
                        ) : (
                          <p className="lcHint">输入第一条沟通记录后展开时间线。</p>
                        )}
                      </section>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mutedCopy">{customers.length ? "没有符合筛选条件的客户。" : "台账为空。任务完成核验后，高匹配线索会自动沉淀到这里，或用线索编码 / 手工方式新增。"}</p>
          )}
        </div>
      </section>
    </section>
  );
}

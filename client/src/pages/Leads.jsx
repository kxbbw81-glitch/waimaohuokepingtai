import { useEffect, useState } from "react";
import { request } from "../api.js";

// 客户线索（页面内升级）：卡片式三栏布局。
// 每张卡：公司信息（名称/介绍/匹配/可信）+ 公开证据与来源 + 核验判断与背调。
export function Leads({ leads, plan, onError }) {
  const [usage, setUsage] = useState(null);
  const [reports, setReports] = useState({});
  const [addedToLedger, setAddedToLedger] = useState({});
  const [running, setRunning] = useState("");
  const [error, setError] = useState("");
  const [exportMessage, setExportMessage] = useState("");
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const deepOn = isAdmin || features.deep_research;

  useEffect(() => {
    request("/research/usage").then(setUsage).catch(() => setUsage(null));
  }, []);

  async function runResearch(lead) {
    setRunning(lead.id);
    setError("");
    try {
      const data = await request(`/research/${deepOn ? "deep" : "lite"}`, { method: "POST", body: { company: lead.company, email: "" } });
      setReports((current) => ({ ...current, [lead.id]: data.report }));
      setUsage(await request("/research/usage"));
    } catch (err) {
      setError(err.message);
      onError?.(err);
    } finally {
      setRunning("");
    }
  }

  async function addToLedger(lead) {
    setError("");
    try {
      await request("/customer-ledger", {
        method: "POST",
        body: {
          company: lead.company,
          country: lead.country,
          website: lead.website,
          grade: lead.fitScore >= 85 ? "A" : "B",
          stage: "待开发",
          fitScore: lead.fitScore,
          confidenceScore: lead.confidenceScore,
          evidence: lead.evidence,
          riskFlags: lead.riskFlags,
          nextAction: "复核证据后发送首封开发信。"
        }
      });
      setAddedToLedger((current) => ({ ...current, [lead.id]: true }));
      setExportMessage(`「${lead.company}」已加入客户台账，可在跟进日程安排首封开发信。`);
      window.setTimeout(() => setExportMessage(""), 3000);
    } catch (err) {
      if (err.code === "UPGRADE_REQUIRED") { setError(err.message); onError?.(err); return; }
      setError(err.message);
    }
  }

  function exportCustomers() {
    const headers = ["数据状态", "序号", "公司名称", "国家", "城市", "官网", "产品/业务范围", "匹配度", "可信度", "客户等级", "公开证据", "风险标记", "个性化切入点", "开发信主题"];
    const rows = leads.map((lead, index) => [
      lead.isDemo ? "历史演示，未核验" : "证据已核对，商务联系待人工确认", index + 1, lead.company, lead.country, lead.city, lead.website, lead.products, lead.fitScore, lead.confidenceScore,
      lead.fitScore >= 84 ? "A 级客户" : lead.fitScore >= 80 ? "B 级客户" : "C 级客户",
      lead.evidence.join("；"), lead.riskFlags.length ? lead.riskFlags.join("；") : "未标记明显风险",
      lead.personalizationHook, lead.outreachSubject
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `客户线索-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setExportMessage(`已导出 ${leads.length} 条客户线索 CSV。`);
    window.setTimeout(() => setExportMessage(""), 2600);
  }

  if (!leads.length) return <section className="emptyState"><strong>尚无客户线索</strong><p>创建真实开发任务后，已核验客户会出现在这里。</p></section>;

  const liteChip = deepOn
    ? <span className="usageChip">轻量背调 <b>不限</b></span>
    : usage && !usage.liteUnlimited
      ? <span className="usageChip">本月轻量背调 <b>{usage.liteUsed} / {usage.liteQuota} 次·月</b></span>
      : <span className="usageChip">轻量背调 <b>额度加载中</b></span>;

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">VERIFIED PROSPECTS · 页面内升级</p><h2>客户线索</h2><p>每条线索 = 公司信息 + 公开证据与来源 + 核验判断与背调，全部可追溯、可人工复核。</p></div>
        <button className="secondaryButton" onClick={exportCustomers} type="button">导出客户</button>
      </div>

      <div className="usageStrip">
        {liteChip}
        {deepOn
          ? <span className="usageChip">深度背调 <b>不限量</b></span>
          : <span className="usageChip isLockedChip">🔒 深度背调 <b>转化版</b>（海关采购分析、黑名单筛查、决策人识别）</span>}
      </div>

      {error && <p className="formError">{error}</p>}
      {leads.some((lead) => lead.isDemo) && <p className="formError" role="status">当前为历史演示数据，不是真实已核验客户；请勿根据其中的评分、证据或开发信进行商务联系。</p>}

      <div className="leadCards">
              {leads.map((lead, index) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  index={index}
                  onResearch={() => runResearch(lead)}
                  onAddToLedger={() => addToLedger(lead)}
                  inLedger={lead.inLedger || addedToLedger[lead.id]}
                  running={running === lead.id}
                  deepOn={deepOn}
                  report={reports[lead.id]}
                />
              ))}
      </div>

      <div className={`gateRow ${deepOn ? "unlocked" : ""}`} style={{ marginTop: 14 }}>
        <span><b>轻量背调（邮箱/MX 验证、注册信息速查、社媒活跃度）</b>：探客版 90 次/月，增长版 900 次/月；转化版轻量不限，并升级为深度背调不限量（海关采购分析、黑名单筛查、决策人识别）。背调由获客 skill 调用客户自配 API 执行。</span>
        {!deepOn && <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "growth", requiredPlanName: "增长版" }, message: "背调加量与深度背调需要升级套餐。" })} type="button">升级增长版 →</button>}
      </div>
      {exportMessage && <p className="saveToast">{exportMessage}</p>}
    </section>
  );
}

function gradeOf(fit) {
  return fit >= 84 ? "A 级客户" : fit >= 80 ? "B 级客户" : "C 级客户";
}

function LeadCard({ lead, index, onResearch, onAddToLedger, inLedger, running, deepOn, report }) {
  const linkedin = `https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(lead.company)}`;
  const google = `https://www.google.com/search?q=${encodeURIComponent(`${lead.company} ${lead.country}`)}`;
  return (
    <article className="leadCard">
      <header className="lcHead">
        <span className="lcNum">{String(index + 1).padStart(2, "0")}</span>
        <div className="lcTitle">
          <span className="lcLoc">
            {lead.country} · {lead.city} · {gradeOf(lead.fitScore)}
            {lead.customerCode ? (
              <span
                className="codeChip mono"
                title="点击复制客户编码"
                onClick={() => { navigator.clipboard?.writeText(lead.customerCode); }}
                type="button"
              >
                {lead.customerCode} ⧉
              </span>
            ) : null}
          </span>
          <h3>{lead.company}</h3>
          <p className="lcIntro">{lead.products}</p>
        </div>
        <div className="lcScores">
          <span className="scoreBadge">匹配 <b>{lead.fitScore}</b></span>
          <span className="scoreBadge alt">可信 <b>{lead.confidenceScore}</b></span>
          <button className="researchBtn secondaryLike" disabled={inLedger} onClick={onAddToLedger} type="button" title="沉淀为客户台账，纳入跟进与背调体系">
            {inLedger ? "已入台账 ✓" : "加入台账"}
          </button>
          <button className="researchBtn" disabled={running} onClick={onResearch} type="button">
            {running ? "背调中…" : deepOn ? "深度背调" : "轻量背调"}
          </button>
        </div>
      </header>
      <div className="lcBody">
        <section className="lcCell">
          <h4>公开证据</h4>
          <ul>{lead.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
          <div className="lcSources">
            <a href={lead.website} target="_blank" rel="noreferrer">企业官网</a>
            <a href={linkedin} target="_blank" rel="noreferrer">领英检索</a>
            <a href={google} target="_blank" rel="noreferrer">谷歌检索</a>
          </div>
          <p className="lcMail">公开商务邮箱：待人工核验</p>
        </section>
        <section className="lcCell">
          <h4>核验判断</h4>
          <p>{lead.personalizationHook}</p>
          <p className="lcNext">建议下一步：先人工复核官网和公开邮箱，再生成首封开发信。</p>
          <div className="lcRisks">
            {lead.riskFlags.length
              ? lead.riskFlags.map((flag) => <span className="riskChip" key={flag}>{flag}</span>)
              : <span className="cleanChip">未标记明显风险</span>}
          </div>
        </section>
        <section className="lcCell lcResearch">
          <h4>背调结果</h4>
          {report?.degraded && <p className="formError">{report.degradationReason || "未完成真实背调，请检查AI服务配置"}</p>}
          {report?.mode === "ai_assessment" && <p className="lcHint">AI辅助分析，不代表已执行工商、MX或海关查询，请核验原始证据。</p>}
          {report ? (
            report.type === "deep" ? (
              <div>
                <p className="lcScoreLine">质量分 <b>{report.qualityScore}</b> · {report.grade} 级</p>
                {report.riskFlags?.length > 0 && <p className="formError">{report.riskFlags.join("；")}</p>}
                {report.dimensions.map((dim) => (
                  <div className="quotaRow" key={dim.label} style={{ marginBottom: 6 }}>
                    <div className="qrLabel"><b>{dim.label}</b><span>{dim.score}/{dim.weight}</span></div>
                    <div className="quotaTrack"><span style={{ width: `${(dim.score / dim.weight) * 100}%` }} /></div>
                  </div>
                ))}
                <p className="lcHint">{report.recommendations[0]}</p>
              </div>
            ) : (
              <div>
                {report.checks.map((check) => (
                  <div className="lcCheck" key={check.item}>
                    <b>{check.item}</b>
                    <span>{check.result}</span>
                    <small>{check.source}</small>
                  </div>
                ))}
              </div>
            )
          ) : (
            <p className="lcHint">
              {deepOn ? "点击右上「深度背调」执行五维评分卡：贸易活跃度 / 公司真实性 / 需求匹配 / 信用风险 / 可触达性。" : "点击右上「轻量背调」执行邮箱 MX、注册信息与社媒活跃度核查。"}
            </p>
          )}
        </section>
      </div>
    </article>
  );
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

import { useEffect, useState } from "react";
import { request } from "../api.js";

// 客户线索（页面内升级）：用量条 + 线索表格（含背调列）+ 说明条，行点击展开证据详情。
// 轻量背调按月配额（探客 90 / 增长 900 / 转化不限），深度背调为转化版能力。
export function Leads({ leads, plan, onError }) {
  const [usage, setUsage] = useState(null);
  const [report, setReport] = useState(null);
  const [expanded, setExpanded] = useState("");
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
    setExpanded(lead.id);
    try {
      const data = await request(`/research/${deepOn ? "deep" : "lite"}`, { method: "POST", body: { company: lead.company, email: "" } });
      setReport({ leadId: lead.id, ...data.report });
      setUsage(await request("/research/usage"));
    } catch (err) {
      setError(err.message);
      onError?.(err);
    } finally {
      setRunning("");
    }
  }

  function exportCustomers() {
    const headers = ["序号", "公司名称", "国家", "城市", "官网", "产品/业务范围", "匹配度", "可信度", "客户等级", "公开证据", "风险标记", "个性化切入点", "开发信主题"];
    const rows = leads.map((lead, index) => [
      index + 1, lead.company, lead.country, lead.city, lead.website, lead.products, lead.fitScore, lead.confidenceScore,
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
        <div><p className="eyebrow">VERIFIED PROSPECTS · 页面内升级</p><h2>客户线索</h2><p>官网、公开证据、评分与风险来自当前选中的任务；点击行展开证据详情，背调按月配额。</p></div>
        <button className="secondaryButton" onClick={exportCustomers} type="button">导出客户</button>
      </div>

      <section className="modulePanel">
        <div className="panelHead">
          <div><p className="eyebrow">IN-PAGE UPGRADE · ② 页面内升级</p><h2>已核验线索</h2></div>
          <span className="panelStatus">{leads.length} 条已核验线索</span>
        </div>
        <div className="panelBody" style={{ paddingTop: 8, overflowX: "auto" }}>
          <div className="usageStrip" style={{ marginBottom: 10 }}>
            {liteChip}
            {deepOn
              ? <span className="usageChip">深度背调 <b>不限量</b></span>
              : <span className="usageChip isLockedChip">🔒 深度背调 <b>转化版</b>（海关采购分析、黑名单筛查、决策人识别）</span>}
          </div>
          {error && <p className="formError">{error}</p>}
          <table className="leadTable">
            <thead><tr><th>公司</th><th>国家 / 城市</th><th>匹配</th><th>可信</th><th style={{ textAlign: "right" }}>背调</th></tr></thead>
            <tbody>
              {leads.map((lead) => (
                <LeadRow
                  key={lead.id}
                  lead={lead}
                  expanded={expanded === lead.id}
                  onToggle={() => setExpanded(expanded === lead.id ? "" : lead.id)}
                  onResearch={() => runResearch(lead)}
                  running={running === lead.id}
                  deepOn={deepOn}
                  usage={usage}
                  report={report}
                />
              ))}
            </tbody>
          </table>
          <div className={`gateRow ${deepOn ? "unlocked" : ""}`} style={{ marginTop: 12 }}>
            <span><b>轻量背调（邮箱/MX 验证、注册信息速查、社媒活跃度）</b>：探客版 90 次/月，增长版 900 次/月；转化版轻量不限，并升级为深度背调不限量（海关采购分析、黑名单筛查、决策人识别）。背调由获客 skill 调用客户自配 API 执行。</span>
            {!deepOn && <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "growth", requiredPlanName: "增长版" }, message: "背调加量与深度背调需要升级套餐。" })} type="button">升级增长版 →</button>}
          </div>
        </div>
      </section>
      {exportMessage && <p className="saveToast">{exportMessage}</p>}
    </section>
  );
}

function LeadRow({ lead, expanded, onToggle, onResearch, running, deepOn, usage, report }) {
  return (
    <>
      <tr className="leadRowClick" onClick={onToggle} style={{ cursor: "pointer" }}>
        <td><b>{lead.company}</b></td>
        <td className="countryCell">{lead.country} · {lead.city}</td>
        <td><span className={`score ${lead.fitScore >= 80 ? "a" : "b"}`}>{lead.fitScore}</span></td>
        <td><span className={`score ${lead.confidenceScore >= 80 ? "a" : "b"}`}>{lead.confidenceScore}</span></td>
        <td style={{ textAlign: "right" }}>
          <button
            className="miniBtn"
            disabled={running}
            onClick={(event) => { event.stopPropagation(); onResearch(); }}
            type="button"
          >
            {running ? "背调中…" : deepOn ? "深度背调" : `轻量背调${usage && !usage.liteUnlimited ? ` · 余 ${Math.max(0, usage.liteQuota - usage.liteUsed)}` : ""}`}
          </button>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={5} style={{ background: "var(--canvas)" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <h4>公开证据</h4>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.8 }}>{lead.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
                <div className="sourceLinks"><a href={lead.website} target="_blank" rel="noreferrer">企业官网</a><span>公开商务邮箱：待核验</span></div>
              </div>
              <div>
                <h4>核验判断</h4>
                <p style={{ fontSize: 12, lineHeight: 1.8 }}>{lead.personalizationHook}</p>
                <p style={{ fontSize: 12 }}>建议下一步：先人工复核官网和公开邮箱，再生成首封开发信。</p>
                <div className="riskList" style={{ marginTop: 6 }}>{lead.riskFlags.length ? lead.riskFlags.map((flag) => <span className="riskChip" key={flag}>{flag}</span>) : <span className="cleanChip">未标记明显风险</span>}</div>
                {report?.leadId === lead.id && (
                  <div style={{ marginTop: 10 }}>
                    <h4>{report.type === "deep" ? `深度背调 · 质量分 ${report.qualityScore}（${report.grade} 级）` : `轻量背调结果`}</h4>
                    {report.riskFlags?.length > 0 && <p className="formError">{report.riskFlags.join("；")}</p>}
                    {report.type === "deep"
                      ? report.dimensions.map((dim) => (
                        <div className="quotaRow" key={dim.label} style={{ marginBottom: 6 }}>
                          <div className="qrLabel"><b>{dim.label}（{dim.weight}）</b><span>{dim.score}</span></div>
                          <div className="quotaTrack"><span style={{ width: `${(dim.score / dim.weight) * 100}%` }} /></div>
                        </div>
                      ))
                      : <table className="leadTable"><tbody>{report.checks.map((check) => <tr key={check.item}><td>{check.item}</td><td>{check.result}</td><td>{check.source}</td></tr>)}</tbody></table>}
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

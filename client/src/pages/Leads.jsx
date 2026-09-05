import { useEffect, useState } from "react";
import { request } from "../api.js";

// 客户线索：全套餐可用（页面内升级）。轻量背调按月配额，深度背调为转化版能力。
export function Leads({ leads, plan, onError }) {
  const [usage, setUsage] = useState(null);
  const [report, setReport] = useState(null);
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
      setReport({ leadId: lead.id, ...data.report });
      const next = await request("/research/usage");
      setUsage(next);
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

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">VERIFIED PROSPECTS · 页面内升级</p><h2>客户线索</h2><p>官网、公开证据、评分与风险来自当前选中的任务；背调按月配额，深度背调为转化版能力。</p></div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {usage && <span className="panelStatus">背调：{usage.liteUnlimited ? "轻量不限" : `${usage.liteUsed} / ${usage.liteQuota} 次·月`}{usage.deepUnlocked ? " · 深度不限" : ""}</span>}
          <button className="secondaryButton" onClick={exportCustomers} type="button">导出客户</button>
        </div>
      </div>
      {error && <p className="formError">{error}</p>}
      <div className="leadList">
        {leads.map((lead, index) => (
          <article className="leadRow" key={lead.id}>
            <section className="leadIdentity">
              <span className="rowNumber">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <p className="leadLocation">{lead.country} · {lead.city}</p>
                <h3>{lead.company}</h3>
                <p className="leadProducts">{lead.products}</p>
                <div className="scoreStack"><span>{lead.fitScore >= 84 ? "A 级客户" : lead.fitScore >= 80 ? "B 级客户" : "C 级客户"}</span><span>匹配 {lead.fitScore}</span><span>可信 {lead.confidenceScore}</span></div>
              </div>
            </section>
            <section className="evidenceCell">
              <h4>公开证据</h4>
              <ul>{lead.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
              <div className="sourceLinks"><a href={lead.website} target="_blank" rel="noreferrer">企业官网</a><span>公开商务邮箱：待核验</span></div>
            </section>
            <section className="assessmentCell">
              <h4>核验与背调</h4>
              <p>{lead.personalizationHook}</p>
              <div className="riskList">{lead.riskFlags.length ? lead.riskFlags.map((flag) => <span className="riskChip" key={flag}>{flag}</span>) : <span className="cleanChip">未标记明显风险</span>}</div>
              <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                <button className="miniBtn" disabled={running === lead.id} onClick={() => runResearch(lead)} type="button">
                  {running === lead.id ? "背调中…" : deepOn ? "深度背调" : `轻量背调${usage && !usage.liteUnlimited ? ` · 余 ${Math.max(0, usage.liteQuota - usage.liteUsed)}` : ""}`}
                </button>
              </div>
            </section>
            {report?.leadId === lead.id && (
              <section className="evidenceCell" style={{ gridColumn: "1 / -1" }}>
                <h4>{report.type === "deep" ? `深度背调报告 · 质量分 ${report.qualityScore}（${report.grade} 级）` : `轻量背调 · ${report.company}`}</h4>
                {report.riskFlags?.length > 0 && <p className="formError">{report.riskFlags.join("；")}</p>}
                {report.type === "deep" ? (
                  <>
                    {report.dimensions.map((dim) => (
                      <div className="quotaRow" key={dim.label} style={{ marginBottom: 6 }}>
                        <div className="qrLabel"><b>{dim.label}（{dim.weight}）</b><span>{dim.score}</span></div>
                        <div className="quotaTrack"><span style={{ width: `${(dim.score / dim.weight) * 100}%` }} /></div>
                      </div>
                    ))}
                    <p className="qcTagline">{report.recommendations.join(" · ")}</p>
                  </>
                ) : (
                  <table className="leadTable">
                    <tbody>{report.checks.map((check) => <tr key={check.item}><td>{check.item}</td><td>{check.result}</td><td>{check.source}</td></tr>)}</tbody>
                  </table>
                )}
              </section>
            )}
          </article>
        ))}
      </div>
      {exportMessage && <p className="saveToast">{exportMessage}</p>}
    </section>
  );
}

function csvCell(value) {
  const text = String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

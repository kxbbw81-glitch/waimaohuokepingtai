import { useEffect, useState } from "react";
import { request } from "../api.js";

// 深度背调（转化版模块）：从客户线索筛选导入或手工粘贴 → 队列 → 五维评分卡报告。
export function Research({ leads, plan, onError }) {
  const [usage, setUsage] = useState(null);
  const [manual, setManual] = useState("");
  const [grade, setGrade] = useState("all");
  const [dateRange, setDateRange] = useState("all");
  const [country, setCountry] = useState("");
  const [keyword, setKeyword] = useState("");
  const [queue, setQueue] = useState([]);
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState("");

  async function loadUsage() {
    try {
      setUsage(await request("/research/usage"));
    } catch (err) {
      onError?.(err);
    }
  }

  useEffect(() => { loadUsage(); }, []);

  const features = plan?.features || {};
  const candidates = leads
    .filter((lead) => grade === "all" || (grade === "A" ? lead.fitScore >= 80 : lead.fitScore < 80))
    .filter((lead) => dateRange === "all" || new Date(lead.createdAt).getTime() >= Date.now() - Number(dateRange) * 86400000)
    .filter((lead) => !country.trim() || lead.country.toLowerCase().includes(country.trim().toLowerCase()))
    .filter((lead) => !keyword.trim() || `${lead.products} ${lead.company}`.toLowerCase().includes(keyword.trim().toLowerCase()));

  function enqueue(company, mode) {
    if (queue.some((item) => item.company === company && item.mode === mode)) return;
    setQueue((list) => [{ company, mode, status: "背调中" }, ...list].slice(0, 12));
    run(company, mode);
  }

  async function run(company, mode) {
    setRunning(company);
    setError("");
    try {
      const data = await request(`/research/${mode}`, { method: "POST", body: { company } });
      setReport(data.report);
      setQueue((list) => list.map((item) => (item.company === company && item.mode === mode ? {
        ...item,
        status: data.report.degraded ? "待人工核验" : "AI分析完成",
        grade: data.report.grade,
        score: data.report.qualityScore,
        risk: data.report.riskFlags?.length ? "命中风险信号" : "",
        at: new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
      } : item)));
      loadUsage();
    } catch (err) {
      setQueue((list) => list.map((item) => (item.company === company && item.mode === mode ? { ...item, status: "失败" } : item)));
      setError(err.message);
      onError?.(err);
    } finally {
      setRunning("");
    }
  }

  function runManual() {
    const names = manual.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 5);
    if (!names.length) return;
    const mode = features.deep_research ? "deep" : "lite";
    names.forEach((name) => enqueue(name, mode));
    setManual("");
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">DEEP RESEARCH · 评分卡决策引擎</p><h2>深度背调</h2><p>从客户线索导入或手工粘贴，执行五维评分卡背调；结果回写线索并反哺开发信、报价与跟进。</p></div>
        {usage && (
          <span className="panelStatus">
            轻量背调：{usage.liteUnlimited ? "不限" : `${usage.liteUsed} / ${usage.liteQuota} 次·月`}
            {usage.deepUnlocked ? " · 深度背调：不限量" : " · 深度背调为转化版能力"}
          </span>
        )}
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className="exportCard">
              <strong>① 从客户线索导入</strong>
              <small>按任务日期、评分等级、国家与产品关键词筛选线索，批量加入背调队列。</small>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
                <select value={dateRange} onChange={(e) => setDateRange(e.target.value)}>
                  <option value="all">全部任务日期</option>
                  <option value="7">最近 7 天完成的任务</option>
                  <option value="30">最近 30 天</option>
                </select>
                <select value={grade} onChange={(e) => setGrade(e.target.value)}>
                  <option value="all">全部评分等级</option>
                  <option value="A">A 级（匹配 ≥ 80）</option>
                  <option value="B">B / C 级（匹配 &lt; 80）</option>
                </select>
                <input placeholder="国家 / 地区筛选" value={country} onChange={(e) => setCountry(e.target.value)} />
                <input placeholder="产品关键词筛选" value={keyword} onChange={(e) => setKeyword(e.target.value)} />
              </div>
              <button className="go" disabled={!candidates.length} onClick={() => candidates.slice(0, 3).forEach((lead) => enqueue(lead.company, features.deep_research ? "deep" : "lite"))} type="button">
                {candidates.length ? `筛选出 ${Math.min(3, candidates.length)} 条 → 加入背调队列` : "没有符合条件的线索"}
              </button>
            </div>
            <div className="exportCard">
              <strong>② 手工粘贴导入</strong>
              <small>每行一个：公司名 / 官网 / 域名 / 关键词（最多 5 行）。</small>
              <textarea value={manual} onChange={(e) => setManual(e.target.value)} placeholder={"Atlas Industrial Supply\nnordic-motion.com"} />
              <button className="go" onClick={runManual} type="button">解析并加入队列</button>
            </div>
            <div className="exportCard">
              <strong>③ 报告反哺客户线索</strong>
              <small>质量分、A/B/C 分级、风险标签与证据来源自动回写，作为开发信、报价与跟进排期的输入。</small>
              <span className="usageChip">{features.deep_research ? "命中风险自动拦截" : "深度背调升级后含海关采购分析、黑名单筛查、决策人识别"}</span>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}

          {queue.length > 0 && (
            <table className="leadTable" style={{ marginTop: 14 }}>
              <thead><tr><th>背调队列 / 报告</th><th>模式</th><th>状态</th><th>质量分</th><th>分级</th><th>风险</th></tr></thead>
              <tbody>
                {queue.map((item, index) => (
                  <tr key={`${item.company}-${item.mode}-${index}`}>
                    <td><b>{item.company}</b><span className="countryCell" style={{ display: "block" }}>{item.at || ""}</span></td>
                    <td>{item.mode === "deep" ? "深度背调" : "轻量背调"}</td>
                    <td>{item.status}{running === item.company ? "…" : ""}</td>
                    <td>{item.score ?? "—"}</td>
                    <td>{item.grade ? `${item.grade} 级` : "—"}</td>
                    <td>{item.risk ? <span className="riskChip">{item.risk}</span> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {report && <ReportCard report={report} />}
        </div>
      </section>
    </section>
  );
}

function ReportCard({ report }) {
  if (report.degraded) return <p className="formError" role="alert">背调服务不可用：本次没有得到真实核验结果，请配置兼容 AI 接口后重试。未生成虚构报告。</p>;
  if (report.type === "lite") {
    return (
      <div className="modulePanel" style={{ marginTop: 14 }}>
        <div className="panelHead"><div><p className="eyebrow">LITE REPORT</p><h2 style={{ fontSize: 14 }}>{report.company} · 轻量背调</h2></div><span className="panelStatus">{report.conclusion}</span></div>
        <div className="panelBody">
          <p className="qcTagline">AI 分析建议，尚未独立核验。采购、资信和联系人信息需人工复核。</p>
          <table className="leadTable">
            <thead><tr><th>核查项</th><th>结果</th><th>来源</th></tr></thead>
            <tbody>{report.checks.map((check) => <tr key={check.item}><td>{check.item}</td><td>{check.result}</td><td>{check.source}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
    );
  }
  return (
    <div className="modulePanel" style={{ marginTop: 14 }}>
      <div className="panelHead">
        <div><p className="eyebrow">DEEP REPORT · 五维评分卡</p><h2 style={{ fontSize: 14 }}>{report.company} · 质量分 {report.qualityScore}（{report.grade} 级）</h2></div>
        <span className="panelStatus">AI分析建议 · 未独立核验</span>
      </div>
      <div className="panelBody">
        {report.riskFlags.length > 0 && <p className="formError">{report.riskFlags.join("；")}</p>}
        {report.dimensions.map((dim) => (
          <div className="quotaRow" key={dim.label} style={{ marginBottom: 8 }}>
            <div className="qrLabel"><b>{dim.label}（{dim.weight}）</b><span>{dim.score}</span></div>
            <div className="quotaTrack"><span style={{ width: `${(dim.score / dim.weight) * 100}%` }} /></div>
          </div>
        ))}
        <p className="qcTagline">近 12 个月进口记录 {report.importRecords.last12Months} 笔 · 均值 {report.importRecords.avgOrderValue} · 决策人：{report.decisionMaker.title}（{report.decisionMaker.channel}）</p>
        <ul className="qcTagline">{report.recommendations.map((item) => <li key={item}>{item}</li>)}</ul>
        <p className="qcTagline">来源：{report.sources.join(" / ")}</p>
      </div>
    </div>
  );
}

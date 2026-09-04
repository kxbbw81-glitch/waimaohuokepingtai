import { useState } from "react";

const modeLabels = {
  fast: "快速模式",
  standard: "标准模式",
  deep: "深度模式"
};

export function Dashboard({ task, onCreateTask, onCancelTask }) {
  const [form, setForm] = useState({
    product: "",
    market: "",
    customerType: "进口商 / 分销商",
    targetCount: 20,
    researchMode: "standard",
    excludeConditions: "",
    website: "",
    notes: ""
  });
  const [error, setError] = useState("");
  const leads = task?.leads || [];
  const active = ["queued", "researching", "verifying", "writing"].includes(task?.status);
  const progressBase = task?.requestedLeads || task?.targetCount || 20;
  const progress = Math.min(100, ((task?.verifiedCount || leads.length) / progressBase) * 100);
  const highFit = leads.filter((lead) => lead.fitScore >= 80).length;
  const contactable = leads.filter((lead) => lead.website).length;
  const drafts = leads.filter((lead) => lead.outreachBody).length;

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.product.trim() || !form.market.trim() || !form.customerType.trim()) {
      setError("请填写产品关键词、目标国家或地区和客户类型。");
      return;
    }
    try {
      await onCreateTask({ ...form, targetCount: Number(form.targetCount) });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="view">
      <section className="workbenchIntro">
        <div>
          <p className="eyebrow">LOCAL DEPLOYMENT · VERSION 4.1</p>
          <h2>AI 外贸客户开发平台</h2>
          <p>一套从客户线索、开发任务、开发信到跟进复盘的外贸工作台。重点不是堆名单，而是先找到有证据、匹配度高、值得联系的买家，再推进下一步。</p>
        </div>
        <div className="costBox">
          <span>本地部署 · 自配模型与搜索服务</span>
          <strong>每次最多开发 20 家</strong>
          <small>可重复创建任务；实际运行消耗由客户自行配置的 AI 模型、搜索服务额度及服务商限速决定。</small>
        </div>
      </section>

      <section className="metricStrip metricFive">
        <article><span>真实客户</span><strong>{leads.length}</strong><small>进入客户台账的有效线索</small></article>
        <article><span>高匹配</span><strong>{highFit}</strong><small>达到匹配阈值，优先处理</small></article>
        <article><span>证据可联系</span><strong>{contactable}</strong><small>有公开联系方式或可核验入口</small></article>
        <article><span>今日待跟进</span><strong>{leads.length ? Math.min(5, leads.length) : 0}</strong><small>当天必须推进的行动</small></article>
        <article><span>开发信草稿</span><strong>{drafts}</strong><small>已生成但尚未确认发送</small></article>
      </section>

      <section className="commandHero">
        <div className="heroCopy">
          <p className="eyebrow">RECOMMENDED WORKFLOW</p>
          <h2>从寻找客户，到开发信与持续跟进，一套平台完成。</h2>
          <ol className="workflowList">
            <li>完善企业与产品资料。</li>
            <li>创建开发任务，或导入已有海关数据。</li>
            <li>优先处理高匹配、证据完整的客户线索。</li>
            <li>生成开发信，人工核对后再发送。</li>
            <li>记录回复，按跟进日程持续推进。</li>
          </ol>
        </div>

        <section className="taskComposer">
          <div className="panelHead">
            <div><p className="eyebrow">03 · DEVELOPMENT TASK</p><h2>创建海外客户开发任务</h2></div>
            <span className="panelStatus">不限总次数 · 单次最多 20 家</span>
          </div>
          <form className="trialForm taskForm" onSubmit={submit}>
            <label><span>产品关键词 *</span><input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} placeholder="例如：industrial parts / packaging materials / consumer electronics" /></label>
            <label><span>目标国家或地区 *</span><input value={form.market} onChange={(e) => setForm({ ...form, market: e.target.value })} placeholder="例如：UAE" /></label>
            <label><span>客户类型 *</span><input value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value })} placeholder="进口商 / 分销商 / 批发商 / 渠道客户" /></label>
            <label><span>目标客户数量 *</span><input type="number" min="1" max="20" value={form.targetCount} onChange={(e) => setForm({ ...form, targetCount: e.target.value })} /></label>
            <label>
              <span>研究模式 *</span>
              <select value={form.researchMode} onChange={(e) => setForm({ ...form, researchMode: e.target.value })}>
                <option value="fast">快速模式：优先查找企业官网和产品匹配信息</option>
                <option value="standard">标准模式：核验官网、业务证据和公开联系方式</option>
                <option value="deep">深度模式：进一步查找负责人并进行交叉核验</option>
              </select>
            </label>
            <label><span>公司官网（选填）</span><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://your-company.com" /></label>
            <label><span>排除条件和补充要求</span><textarea value={form.excludeConditions} onChange={(e) => setForm({ ...form, excludeConditions: e.target.value })} placeholder="排除零售商、排除无官网公司、优先找进口商等" /></label>
            <label><span>企业资料补充（选填）</span><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="主营产品、应用领域、认证标准、可验证供应优势" /></label>
            <p className="browserNote">平台不限制客户开发总量；实际运行受客户自行配置的 AI 模型、搜索服务额度及服务商限速影响。开发信发送前必须人工确认。</p>
            {error && <p className="formError">{error}</p>}
            <div className="formActions">
              <button className="primaryButton" disabled={active} type="submit">{active ? "任务执行中" : "创建开发任务"}</button>
              <span>任务可后台运行，并实时显示任务状态、核验进度和已完成客户数量。</span>
            </div>
          </form>
        </section>
      </section>

      {task && (
        <section className="panel liveTask">
          <div className="panelHead">
            <div><p className="eyebrow">LIVE TASK</p><h2>当前开发进度</h2></div>
            {active && <button className="secondaryButton" onClick={() => onCancelTask(task.id)} type="button">取消任务</button>}
          </div>
          <div className="progressLayout">
            <div className="progressMain">
              <div><span>{task.stageLabel}</span><strong>{task.verifiedCount}/{progressBase}</strong></div>
              <div className="progressTrack"><span style={{ transform: `scaleX(${progress / 100})` }} /></div>
              <p>{task.currentCompany || "尚未开始核验公司"} · {modeLabels[task.researchMode] || "标准模式"}</p>
            </div>
            <dl>
              <div><dt>任务状态</dt><dd>{task.statusText}</dd></div>
              <div><dt>客户类型</dt><dd>{task.customerType}</dd></div>
              <div><dt>候选企业</dt><dd>{task.candidateCount}</dd></div>
            </dl>
          </div>
        </section>
      )}
    </section>
  );
}

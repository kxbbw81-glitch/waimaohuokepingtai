import { useEffect, useState } from "react";
import { request } from "../api.js";

const modeLabels = { fast: "快速模式", standard: "标准模式", deep: "深度模式" };

const emptyBoard = {
  customers: { total: 0, highMatch: 0, contactable: 0, top: [] },
  todayFollowups: { count: 0, overdueCount: 0, items: [], tomorrow: { count: 0, items: [] } },
  drafts: { pending: 0, sent: 0, items: [] },
  holidayWindow: null
};

export function Dashboard({ session, plan, task, tasks = [], workbench, acquisitionSkills = [], onCreateTask, onCancelTask, onSelectTask, onNavigate, onError }) {
  const [form, setForm] = useState({
    product: "",
    market: "",
    customerType: "进口商 / 分销商",
    targetCount: "",
    researchMode: "standard",
    acquisitionSkillId: "",
    excludeConditions: "",
    website: "",
    notes: ""
  });
  const [error, setError] = useState("");
  const [researchUsage, setResearchUsage] = useState(null);
  const board = workbench || emptyBoard;
  const quotas = plan?.quotas || {};
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const maxBatch = quotas.maxBatchSize || 20;
  const progressTasks = tasks.slice(0, 6);

  useEffect(() => {
    request("/research/usage").then(setResearchUsage).catch(() => setResearchUsage(null));
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError("");
    if (!form.product.trim() || !form.market.trim() || !form.customerType.trim()) {
      setError("请填写产品关键词、目标国家或地区和客户类型。");
      return;
    }
    try {
      await onCreateTask({ ...form, targetCount: Math.min(Number(form.targetCount) || maxBatch, maxBatch), acquisitionSkillId: form.acquisitionSkillId || acquisitionSkills[0]?.id || "" });
      setForm({ ...form, product: "", targetCount: "" });
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  const remindersLocked = !isAdmin && !features.followup_reminders;
  const reminderItems = board.todayFollowups.items || [];
  const holidayTask = board.holidayWindow;

  return (
    <section className="view">
      <div className="cockpitRow">
        <section className={`modulePanel reminderPanel ${remindersLocked ? "lockOverlay isVeiled" : ""}`}>
          <div className="panelHead">
            <div><p className="eyebrow">FOLLOW-UP RADAR · 来自跟进计划</p><h2>今日待跟进</h2></div>
            <span className="panelStatus">逾期 {board.todayFollowups.overdueCount || 0} · 今天 {Math.max(0, (board.todayFollowups.count || 0) - (board.todayFollowups.overdueCount || 0))}{board.todayFollowups.tomorrow?.count ? ` · 明天 ${board.todayFollowups.tomorrow.count}` : ""}</span>
          </div>
          <div className="panelBody reminderList">
            {reminderItems.length ? reminderItems.map((item) => (
              <article className={`followupItem ${item.dueDate < board.today ? "isOverdue" : ""}`} key={item.id}>
                <span className={`tag mono ${item.dueDate < board.today ? "overdue" : "today"}`}>{item.dueDate < board.today ? "已逾期" : "今天"}</span>
                <div>
                  <strong>{item.company}</strong>
                  <span>{item.stage} · {item.dueDate}</span>
                  <p>{item.action}</p>
                </div>
                <button className="textButton" onClick={() => onNavigate("followups")} type="button">去处理 →</button>
              </article>
            )) : <p className="mutedCopy">今天没有到期的跟进行动。完成客户核验或安排下一步后，行动会出现在这里。</p>}
            {holidayTask && (
              <article className="followupItem isHoliday">
                <span className="tag holiday mono">节日窗口</span>
                <div>
                  <strong>节前催单：{holidayTask.country}客户 × {holidayTask.customerCount}</strong>
                  <span>{holidayTask.name} · {holidayTask.date} · 还有 {holidayTask.daysUntil} 天</span>
                  <p>{holidayTask.advice?.[0] || "放假前是催单、发货、节日营销的黄金窗口。"}</p>
                </div>
                <button className="textButton" onClick={() => onNavigate("leads")} type="button">去处理 →</button>
              </article>
            )}
          </div>
          {remindersLocked && (
            <div className="veil">
              <div>
                <strong>自动提醒属于增长版能力</strong>
                <small>跟进日程基础记录不受影响；升级后解锁今日提醒、逾期预警与 3/7/14/30 自动节奏</small>
                <button className="veilBtn" onClick={() => onNavigate("followups")} type="button">查看基础跟进 →</button>
              </div>
            </div>
          )}
        </section>

        <section className="modulePanel">
          <div className="panelBody quotaCard">
            <div className="qcHead"><strong>{plan?.name || "探客版"}{isAdmin ? " · 管理员" : ""}</strong><span>¥{plan?.price ?? 299} / 买断</span></div>
            <p className="qcTagline">{plan?.tagline}</p>
            <QuotaRow label="客户台账" used={board.customers.total} total={quotas.customerLedgerLimit} />
            <QuotaRow label="本月海关数据（条）" used={null} total={quotas.customsRecordsPerMonth} />
            <QuotaRow label="今日发信量（封）" used={null} total={quotas.dailySendLimit} />
            <QuotaRow
              label="轻量背调（次/月）"
              used={researchUsage ? researchUsage.liteUsed : 0}
              total={researchUsage ? (researchUsage.liteUnlimited ? null : researchUsage.liteQuota) : quotas.liteResearchPerMonth}
            />
            <p className="qcTagline" style={{ marginTop: 6 }}>
              {quotas.liteResearchPerMonth === null ? "轻量背调不限 · 深度背调不限量" : `深度背调为转化版能力`} · 团队 {quotas.teamMembers ?? 1} 人 · 售后 {plan?.supportDesc || "3 天安装排障"}
            </p>
            {plan?.key !== "conversion" && !isAdmin && (
              <button className="upgradeBtn" onClick={() => onNavigate("trial")} type="button">升级到{plan?.key === "explorer" ? "增长" : "转化"}版 →</button>
            )}
          </div>
        </section>
      </div>

      <section className="metricStrip metricFive" aria-label="工作台核心指标">
        <article><span>开发任务</span><strong>{tasks.length}</strong><small>{tasks.some(isActiveTask) ? `${tasks.filter(isActiveTask).length} 组正在后台运行` : "暂无运行中的任务"}</small></article>
        <article><span>真实客户</span><strong>{board.customers.total}</strong><small>客户台账已核验买家</small></article>
        <article><span>高匹配</span><strong>{board.customers.highMatch}</strong><small>匹配分 ≥ 80，优先跟进</small></article>
        <article><span>证据可联系</span><strong>{board.customers.contactable}</strong><small>有公开联系方式或核验入口</small></article>
        <article><span>开发信草稿</span><strong>{board.drafts.pending}</strong><small>待人工确认发送</small></article>
      </section>

      <section className="cockpitRow2">
        <section className="modulePanel">
          <div className="panelHead">
            <div><p className="eyebrow">QUICK START</p><h2>快捷创建开发任务</h2></div>
            <span className="panelStatus">单次最多 {maxBatch} 家 · 并发 {quotas.concurrentTasks ?? 1} 组</span>
          </div>
          <form className="trialForm taskForm" onSubmit={submit}>
            <label><span>产品关键词 *</span><input value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} placeholder="例如：industrial parts / packaging materials" /></label>
            <label><span>目标国家或地区 *</span><input value={form.market} onChange={(e) => setForm({ ...form, market: e.target.value })} placeholder="例如：UAE" /></label>
            <label><span>客户类型 *</span><input value={form.customerType} onChange={(e) => setForm({ ...form, customerType: e.target.value })} /></label>
            <label><span>目标客户数量 *（上限 {maxBatch} 家）</span>
              <input type="number" min="1" max={maxBatch} value={form.targetCount} onChange={(e) => setForm({ ...form, targetCount: e.target.value })} placeholder={`默认 ${maxBatch}`} />
            </label>
            <label>
              <span>获客 skill *（当前可用 {acquisitionSkills.length || 1} 套）</span>
              <select value={form.acquisitionSkillId} onChange={(e) => setForm({ ...form, acquisitionSkillId: e.target.value })}>
                {(acquisitionSkills.length ? [{ id: "", name: "WebSearch 买家搜索（默认）" }, ...acquisitionSkills] : [{ id: "", name: "WebSearch 买家搜索（默认）" }]).map((skill) => (
                  <option key={skill.id || skill.name} value={skill.id}>{skill.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>研究模式 *</span>
              <select value={form.researchMode} onChange={(e) => setForm({ ...form, researchMode: e.target.value })}>
                <option value="fast">快速模式：优先查找企业官网和产品匹配信息</option>
                <option value="standard">标准模式：核验官网、业务证据和公开联系方式</option>
                <option value="deep">深度模式：进一步查找负责人并进行交叉核验</option>
              </select>
            </label>
            <label><span>排除条件和补充要求</span><textarea value={form.excludeConditions} onChange={(e) => setForm({ ...form, excludeConditions: e.target.value })} placeholder="排除零售商、排除无官网公司等" /></label>
            <p className="browserNote">平台不限制客户开发总量；实际运行受客户自行配置的 AI 模型、搜索服务额度及服务商限速影响。开发信发送前必须人工确认。</p>
            {error && <p className="formError">{error}</p>}
            <div className="formActions">
              <button className="primaryButton" type="submit">开始开发 →</button>
              <span>批量、并发与 Skill 数量随套餐提升；详见「套餐与公开体验」。</span>
            </div>
          </form>
        </section>

        <section className="modulePanel">
          <div className="panelHead">
            <div><p className="eyebrow">SERVER AGENT</p><h2>进行中任务</h2></div>
            <span className="panelStatus">并发上限 {quotas.concurrentTasks ?? 1} 组</span>
          </div>
          <div className="progressCardGrid">
            {progressTasks.length ? progressTasks.map((item, index) => {
              const base = item.targetCount || item.requestedLeads || maxBatch;
              const progress = Math.min(100, ((item.verifiedCount || 0) / base) * 100);
              return (
                <article className="progressCard" key={item.id}>
                  <header>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <strong>{item.product || "开发任务"}</strong>
                    <b className={`statusPill status-${item.status}`}>{item.statusText}</b>
                  </header>
                  <div className="progressTrack"><span style={{ transform: `scaleX(${progress / 100})` }} /></div>
                  <dl>
                    <div><dt>目标</dt><dd>{base} 家</dd></div>
                    <div><dt>已核验</dt><dd>{item.verifiedCount}/{base}</dd></div>
                    <div><dt>获客 skill</dt><dd>{item.acquisitionSkillName || "默认"}</dd></div>
                  </dl>
                  <footer>
                    {item.status === "completed" && <button className="textButton" onClick={() => onSelectTask(item.id)} type="button">查看结果</button>}
                    {isActiveTask(item.status) && <button className="textButton mutedAction" onClick={() => onCancelTask(item.id)} type="button">取消</button>}
                  </footer>
                </article>
              );
            }) : <p className="mutedCopy">暂无任务。左侧提交产品与目标市场后，进度会出现在这里。</p>}
          </div>
        </section>
      </section>

      <section className="modulePanel">
        <div className="panelHead">
          <div><p className="eyebrow">TOP MATCH PREVIEW</p><h2>最近高匹配客户</h2></div>
          <span className="panelStatus">完整列表见「客户线索」</span>
        </div>
        <div className="panelBody leadMiniList">
          {board.customers.top.length ? board.customers.top.map((customer) => (
            <article className="wbCustomer" key={customer.id}>
              <div><strong>{customer.company}</strong><span>{customer.country} · {customer.stage} · {customer.grade} 级</span></div>
              <b>{customer.fitScore}</b>
            </article>
          )) : <p className="mutedCopy">客户台账暂无客户。开发任务完成核验后，评分最高的买家会出现在这里。</p>}
        </div>
      </section>
    </section>
  );
}

function QuotaRow({ label, used, total }) {
  if (total === 0) {
    return (
      <div className="quotaRow">
        <div className="qrLabel"><b>{label}</b><span>未包含 · 升级解锁</span></div>
      </div>
    );
  }
  const pct = total === null || total === undefined ? 100 : Math.min(100, ((used || 0) / total) * 100);
  return (
    <div className="quotaRow">
      <div className="qrLabel"><b>{label}</b><span>{total === null || total === undefined ? "不限量" : `${used || 0} / ${total}`}</span></div>
      <div className="quotaTrack"><span style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function isActiveTask(status) {
  return ["queued", "researching", "verifying", "writing"].includes(status);
}

import { useEffect, useState } from "react";
import { request } from "../api.js";
import { TaskComposer } from "../components/TaskComposer.jsx";

const emptyBoard = {
  customers: { total: 0, highMatch: 0, contactable: 0, top: [] },
  todayFollowups: { count: 0, overdueCount: 0, items: [], tomorrow: { count: 0, items: [] } },
  drafts: { pending: 0, sent: 0, items: [] },
  holidayWindow: null
};

export function Dashboard({ session, plan, guestQuota = null, task, tasks = [], workbench, acquisitionSkills = [], onCreateTask, onCancelTask, onSelectTask, onNavigate, onError }) {
  const [researchUsage, setResearchUsage] = useState(null);
  const board = workbench || emptyBoard;
  const quotas = plan?.quotas || {};
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const maxBatch = quotas.maxBatchSize || 20;
  const progressTasks = tasks.slice(0, 6);
  const activeCount = tasks.filter(item => isActiveTask(item.status)).length;

  useEffect(() => {
    request("/research/usage").then(setResearchUsage).catch(() => setResearchUsage(null));
  }, []);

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
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="veilBtn" onClick={() => onNavigate("trial")} type="button">升级增长版 ¥599 →</button>
                  <button className="veilBtn" style={{ background: "rgba(120,215,202,0.2)", color: "#cdeee8", border: "1px solid rgba(120,215,202,0.3)" }} onClick={() => onNavigate("followups")} type="button">查看基础跟进</button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="modulePanel">
          <div className="panelBody quotaCard">
            <div className="qcHead"><strong>{plan?.name || "探客版"}{isAdmin ? " · 管理员" : ""}</strong><span>¥{plan?.price ?? 299} / 买断</span></div>
            <p className="qcTagline">{plan?.tagline}</p>
            <QuotaRow label="客户台账" used={board.customers.total} total={quotas.customerLedgerLimit} />
            <QuotaRow label="本月海关数据（条）" used={board.usage?.customsThisMonth ?? 0} total={quotas.customsRecordsPerMonth} />
            <QuotaRow label="今日发信量（封）" used={board.usage?.sentToday ?? 0} total={quotas.dailySendLimit} />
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
        <article><span>开发任务</span><strong>{tasks.length}</strong><small>{activeCount ? `${activeCount} 组正在后台运行` : "暂无运行中的任务"}</small></article>
        <article><span>真实客户</span><strong>{board.customers.total}</strong><small>不含历史样例，联系前需复核</small></article>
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
          <div className="panelBody">
            <TaskComposer plan={plan} guestQuota={guestQuota} acquisitionSkills={acquisitionSkills} onCreateTask={onCreateTask} onError={onError} submitLabel="开始开发 →" />
          </div>
        </section>

        <section className="modulePanel">
          <div className="panelHead">
            <div><p className="eyebrow">SERVER AGENT</p><h2>最近任务与进度</h2></div>
            <span className="panelStatus">并发上限 {quotas.concurrentTasks ?? 1} 组</span>
          </div>
          <div className="progressCardGrid">
            {progressTasks.length ? progressTasks.map((item, index) => {
              const base = item.targetCount || item.requestedLeads || maxBatch;
              const groupTotal = Math.max(1, Math.ceil(base / 20));
              const currentGroup = item.currentGroup || 1;
              const inGroup = item.groupVerifiedCount || 0;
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
                    <div><dt>目标</dt><dd>{base} 家 · {groupTotal} 组</dd></div>
                    <div><dt>当前</dt><dd>第 {currentGroup} 组 · 组内 {inGroup}/20</dd></div>
                    <div><dt>已核验</dt><dd>{item.verifiedCount}/{base}</dd></div>
                    <div><dt>获客 skill</dt><dd>{item.acquisitionSkillName || "默认"}</dd></div>
                  </dl>
                  <footer>
                    {!isActiveTask(item.status) && <button className="textButton" onClick={() => onSelectTask(item.id)} type="button">查看结果</button>}
                    {isActiveTask(item.status) && <button className="textButton mutedAction" onClick={() => onCancelTask(item.id).catch(onError)} type="button">取消</button>}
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

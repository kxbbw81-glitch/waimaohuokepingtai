// 客户开发：任务列表（页面内升级）。批量/并发上限随套餐，由服务端强制。
export function Tasks({ tasks, plan, onSelect }) {
  const quotas = plan?.quotas || {};
  if (!tasks.length) return <section className="emptyState"><strong>尚无开发任务</strong><p>在工作台提交产品与目标市场后，任务状态会出现在这里。</p></section>;
  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">DEVELOPMENT TASKS · 页面内升级</p><h2>客户开发</h2><p>排队、检索、核验、开发信生成进度；批量与并发随套餐提升。</p></div>
        <span className="panelStatus">并发上限 {quotas.concurrentTasks ?? 1} 组 · 单次 {quotas.maxBatchSize ?? 20} 家</span>
      </div>
      <div className="taskList">
        {tasks.map((task, index) => {
          const base = task.targetCount || task.requestedLeads || quotas.maxBatchSize || 20;
          return (
            <article className="taskRow" key={task.id}>
              <div className="taskIdentity"><span className="rowNumber">{String(index + 1).padStart(2, "0")}</span><div><strong>{task.product}</strong><small>{task.market} · {task.customerType} · {task.researchMode}</small></div></div>
              <div className="taskProgressCopy">
                <strong>{task.verifiedCount} / {base}</strong>
                <small>{task.acquisitionSkillName || "默认获客 skill"}</small>
                <div className="miniProgressTrack"><span style={{ transform: `scaleX(${Math.min(1, (task.verifiedCount || 0) / base)})` }} /></div>
              </div>
              <span className={`statusPill status-${task.status}`}>{task.statusText}</span>
              <button className="textButton" onClick={() => onSelect(task.id)} type="button">查看结果</button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

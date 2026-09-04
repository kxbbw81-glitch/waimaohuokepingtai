export function Tasks({ tasks, onSelect }) {
  if (!tasks.length) return <section className="emptyState"><strong>尚无开发任务</strong><p>提交产品与目标市场后，任务状态会出现在这里。</p></section>;
  return (
    <section className="view">
      <div className="viewHeading"><div><p className="eyebrow">03 · RESEARCH OPERATIONS</p><h2>开发任务</h2><p>查看排队、检索、核验、开发信生成和补足状态。</p></div></div>
      <div className="taskList">
        {tasks.map((task, index) => (
          <article className="taskRow" key={task.id}>
            <div className="taskIdentity"><span className="rowNumber">{String(index + 1).padStart(2, "0")}</span><div><strong>{task.product}</strong><small>{task.market} · {task.customerType} · {task.researchMode}</small></div></div>
            <div className="taskProgressCopy"><strong>{task.verifiedCount} / {task.requestedLeads || 20}</strong><small>已核验客户</small></div>
            <span className={`statusPill status-${task.status}`}>{task.statusText}</span>
            <button className="textButton" onClick={() => onSelect(task.id)} type="button">查看结果</button>
          </article>
        ))}
      </div>
    </section>
  );
}

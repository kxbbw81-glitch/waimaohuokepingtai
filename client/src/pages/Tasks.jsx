import { TaskComposer } from "../components/TaskComposer.jsx";

const modeLabels = { fast: "快速模式", standard: "标准模式", deep: "深度模式" };

function isActiveTask(status) {
  return ["queued", "researching", "verifying", "writing"].includes(status);
}

// 客户开发页（页面内升级）：页顶用量条 + 完整创建表单 + 全部任务进度。
export function Tasks({ tasks = [], plan, guestQuota = null, acquisitionSkills = [], onCreateTask, onCancelTask, onSelect, onPrepareOutreach, onError }) {
  const quotas = plan?.quotas || {};
  const maxBatch = quotas.maxBatchSize || 20;
  const activeCount = tasks.filter((task) => isActiveTask(task.status)).length;
  const skillCount = acquisitionSkills.length || 1;

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">DEVELOPMENT TASKS</p><h2>客户开发</h2><p>每组最多 20 家，按实际证据结果推进。未找到足够客户时显示缺口，不补充样例。</p></div>
      </div>

      <div className="usageStrip">
        <span className="usageChip">进行中任务 <b>{activeCount} / {quotas.concurrentTasks ?? 1}</b></span>
        <span className="usageChip">单次批量上限 <b>{maxBatch} 家</b></span>
        <span className="usageChip">分组推进 <b>20 家/组 · 最多 {Math.max(1, Math.ceil(maxBatch / 20))} 组</b></span>
        <span className="usageChip">获客 Skill <b>{skillCount} / 6 套</b></span>
        <span className="usageChip">{guestQuota !== null ? <>体验剩余 <b>{guestQuota} 家</b></> : <>本月开发量 <b>不限</b></>}</span>
      </div>

      <section className="modulePanel" style={{ marginTop: 14 }}>
        <div className="panelHead">
          <div><p className="eyebrow">NEW TASK</p><h2>创建海外客户开发任务</h2></div>
          <span className="panelStatus">并发上限 {quotas.concurrentTasks ?? 1} 组 · 单次最多 {maxBatch} 家</span>
        </div>
        <div className="panelBody">
          <TaskComposer plan={plan} guestQuota={guestQuota} acquisitionSkills={acquisitionSkills} onCreateTask={onCreateTask} onError={onError} />
        </div>
      </section>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelHead">
          <div><p className="eyebrow">SERVER AGENT PROGRESS</p><h2>全部任务进度</h2></div>
          <span className="panelStatus">{tasks.length ? `共 ${tasks.length} 组` : "暂无任务"}</span>
        </div>
        <div className="panelBody">
          {tasks.length ? (
            <div className="taskList">
              {tasks.map((task, index) => {
                const base = task.targetCount || task.requestedLeads || maxBatch;
                const groupTotal = Math.max(1, Math.ceil(base / 20));
                const currentGroup = task.currentGroup || 1;
                return (
                  <article className="taskRow" key={task.id}>
                    <div className="taskIdentity"><span className="rowNumber">{String(index + 1).padStart(2, "0")}</span><div><strong>{task.product}</strong><small>{task.market} · {task.customerType} · {modeLabels[task.researchMode] || "标准模式"}</small></div></div>
                    <div className="taskProgressCopy">
                      <strong>{task.verifiedCount} / {base}</strong>
                      <small>第 {currentGroup}/{groupTotal} 组 · 组内 {task.groupVerifiedCount || 0}/20 · {task.acquisitionSkillName || "默认获客 skill"}</small>
                      <div className="miniProgressTrack"><span style={{ transform: `scaleX(${Math.min(1, (task.verifiedCount || 0) / base)})` }} /></div>
                    </div>
                    <span className={`statusPill status-${task.status}`}>{task.statusText}</span>
                    <button className="textButton" onClick={() => onSelect(task.id)} type="button">查看结果</button>
                    {!isActiveTask(task.status) && task.verifiedCount > 0 && <button className="textButton" onClick={() => onPrepareOutreach(task.id)} type="button">准备本组开发信</button>}
                    {isActiveTask(task.status) && <button className="textButton" onClick={() => onCancelTask(task.id).catch(onError)} type="button">取消</button>}
                  </article>
                );
              })}
            </div>
          ) : <p className="mutedCopy">暂无任务。上方提交产品与目标市场后，进度会出现在这里。</p>}
        </div>
      </section>
    </section>
  );
}

export function Followups({ leads }) {
  const stages = ["新线索", "已筛选", "待开发", "已联系", "已回复", "已报价", "已成交"];
  const schedule = leads.slice(0, 6).map((lead, index) => ({
    company: lead.company,
    stage: stages[Math.min(index + 1, stages.length - 1)],
    nextAction: index % 2 === 0 ? "发送首封开发信后第 3 天跟进" : "核对回复状态并准备下一步问题",
    date: ["第3天", "第7天", "第14天", "第30天"][index % 4]
  }));

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">04 · FOLLOW-UP CALENDAR</p><h2>跟进日程</h2><p>把客户推进、回复和下一步行动排成可执行的日程，默认节奏为第 3 天、第 7 天、第 14 天、第 30 天。</p></div>
      </div>
      <div className="moduleGrid">
        <section className="modulePanel">
          <h3>客户阶段</h3>
          <div className="stageFlow">{stages.map((stage) => <span key={stage}>{stage}</span>)}</div>
        </section>
        <section className="modulePanel">
          <h3>今日待跟进</h3>
          {schedule.length ? schedule.map((item) => (
            <article className="followupItem" key={`${item.company}-${item.date}`}>
              <strong>{item.company}</strong>
              <span>{item.stage} · {item.date}</span>
              <p>{item.nextAction}</p>
            </article>
          )) : <p className="mutedCopy">暂无客户线索。创建开发任务后，这里会生成跟进行动。</p>}
        </section>
      </div>
    </section>
  );
}

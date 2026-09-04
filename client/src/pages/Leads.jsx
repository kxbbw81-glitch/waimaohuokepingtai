export function Leads({ leads }) {
  if (!leads.length) return <Empty title="尚无客户线索" copy="创建真实开发任务后，已核验客户会出现在这里。" />;
  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">02 · VERIFIED PROSPECTS</p><h2>客户线索</h2><p>官网、公开证据、来源链接、匹配和风险来自当前选中的任务。</p></div>
        <button className="secondaryButton" type="button">导出客户</button>
      </div>
      <div className="leadList">
        {leads.map((lead, index) => (
          <article className="leadRow" key={lead.id}>
            <section className="leadIdentity">
              <span className="rowNumber">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <p className="leadLocation">{lead.country} · {lead.city}</p>
                <h3>{lead.company}</h3>
                <p className="leadProducts">{lead.products}</p>
                <div className="scoreStack"><span>{lead.fitScore >= 84 ? "A 级客户" : lead.fitScore >= 80 ? "B 级客户" : "C 级客户"}</span><span>匹配 {lead.fitScore}</span><span>可信 {lead.confidenceScore}</span><span>阶段 待开发</span></div>
              </div>
            </section>
            <section className="evidenceCell">
              <h4>公开证据</h4>
              <ul>{lead.evidence.map((item) => <li key={item}>{item}</li>)}</ul>
              <div className="sourceLinks"><a href={lead.website} target="_blank" rel="noreferrer">企业官网</a><span>公开商务邮箱：待核验</span></div>
            </section>
            <section className="assessmentCell">
              <h4>核验判断</h4>
              <p>{lead.personalizationHook}</p>
              <p>建议下一步：先人工复核官网和公开邮箱，再生成首封开发信。</p>
              <div className="riskList">{lead.riskFlags.length ? lead.riskFlags.map((flag) => <span className="riskChip" key={flag}>{flag}</span>) : <span className="cleanChip">未标记明显风险</span>}</div>
            </section>
          </article>
        ))}
      </div>
    </section>
  );
}

function Empty({ title, copy }) {
  return <section className="emptyState"><strong>{title}</strong><p>{copy}</p></section>;
}

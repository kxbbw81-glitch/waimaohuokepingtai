export function Outreach({ leads, onLocked }) {
  if (!leads.length) return <section className="emptyState"><strong>尚无开发信</strong><p>完成客户核验后，英文开发信草稿会出现在这里。</p></section>;
  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">05 · EVIDENCE-BASED OUTREACH</p><h2>开发信</h2><p>基于客户证据和用户确认过的企业资料生成首封信与跟进信。发送前必须人工查看、编辑和确认。</p></div>
        <button className="secondaryButton" onClick={() => onLocked("导出开发信")} type="button">批量导出</button>
      </div>
      <div className="outreachList">
        {leads.map((lead, index) => (
          <article className="outreachCard" key={lead.id}>
            <header><div><span className="rowNumber">{String(index + 1).padStart(2, "0")}</span><div><p className="leadLocation">{lead.country} · {lead.city}</p><h3>{lead.company}</h3></div></div><span className="draftChip">草稿 · 人工确认</span></header>
            <section className="draftSubject"><span>SUBJECT</span><strong>{lead.outreachSubject}</strong><button className="copyButton" onClick={() => navigator.clipboard.writeText(lead.outreachSubject)} type="button">复制主题</button></section>
            <pre className="draftBody">{lead.outreachBody}</pre>
            <div className="draftActions"><button className="secondaryButton" onClick={() => navigator.clipboard.writeText(lead.outreachBody)} type="button">复制正文</button><button className="primaryButton" onClick={() => onLocked("发送")} type="button">发送邮件</button></div>
          </article>
        ))}
      </div>
    </section>
  );
}

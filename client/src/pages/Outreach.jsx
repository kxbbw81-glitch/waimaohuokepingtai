// 开发信：AI 开发信全套餐可用；发送入口按套餐分流（转化版 → 邮件发送页）。
export function Outreach({ leads, plan, onUpgrade, onNavigate }) {
  const features = plan?.features || {};
  const canSend = plan?.isAdmin || features.email_send;

  if (!leads.length) return <section className="emptyState"><strong>尚无开发信</strong><p>完成客户核验后，英文开发信草稿会出现在这里。</p></section>;

  function exportCsv() {
    const headers = ["公司", "国家", "主题", "正文"];
    const rows = leads.map((lead) => [lead.company, lead.country, lead.outreachSubject, lead.outreachBody]);
    const csv = [headers, ...rows].map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `开发信草稿-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">EVIDENCE-BASED OUTREACH</p><h2>开发信</h2><p>基于客户证据生成首封信与跟进信。发送前必须人工查看、编辑和确认。</p></div>
        <button className="secondaryButton" onClick={exportCsv} type="button">批量导出</button>
      </div>
      <div className="outreachList">
        {leads.map((lead, index) => (
          <article className="outreachCard" key={lead.id}>
            <header><div><span className="rowNumber">{String(index + 1).padStart(2, "0")}</span><div><p className="leadLocation">{lead.country} · {lead.city}</p><h3>{lead.company}</h3></div></div><span className="draftChip">草稿 · 人工确认</span></header>
            <section className="draftSubject"><span>SUBJECT</span><strong>{lead.outreachSubject}</strong><button className="copyButton" onClick={() => navigator.clipboard.writeText(lead.outreachSubject)} type="button">复制主题</button></section>
            <pre className="draftBody">{lead.outreachBody}</pre>
            <div className="draftActions">
              <button className="secondaryButton" onClick={() => navigator.clipboard.writeText(lead.outreachBody)} type="button">复制正文</button>
              {canSend
                ? <button className="primaryButton" onClick={() => onNavigate("send")} type="button">去发送 →</button>
                : <button className="primaryButton" onClick={() => onUpgrade("email_send")} type="button">发送邮件 🔒 转化版</button>}
            </div>
          </article>
        ))}
      </div>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelBody">
          <div className="exportGrid">
            <div className={`exportCard ${canSend ? "" : "isLockedCard"}`}>
              <strong>一键发送</strong>
              <small>发送前必须人工确认；发送记录与失败重试在「邮件发送」页管理。</small>
              {canSend
                ? <button className="go" onClick={() => onNavigate("send")} type="button">去发送</button>
                : <button className="lockTag" onClick={() => onUpgrade("email_send")} type="button">🔒 转化版</button>}
            </div>
            <div className="exportCard">
              <strong>批量导出</strong>
              <small>开发信草稿导出 CSV，便于在外部编辑器继续润色（全套餐可用）。</small>
              <button className="go" onClick={exportCsv} type="button">导出 CSV</button>
            </div>
          </div>
          <div className={`gateRow ${canSend ? "unlocked" : ""}`}>
            <span><b>一键邮件发送属于转化版模块</b>：开发信的生成、编辑与复制不受影响；升级后解锁 SMTP 发送、发送记录与失败重试。</span>
            {!canSend && <button className="upBtn" onClick={() => onUpgrade("email_send")} type="button">升级转化版 →</button>}
          </div>
        </div>
      </section>
    </section>
  );
}

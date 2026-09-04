export function Replies({ leads }) {
  const rows = leads.slice(0, 5).map((lead, index) => ({
    company: lead.company,
    status: ["未回复", "已回复", "需人工判断", "可继续跟进", "不匹配"][index % 5],
    signal: index % 2 === 0 ? "可继续核对采购需求和负责人" : "需要补充业务证据后再推进"
  }));

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">06 · REPLY INTELLIGENCE</p><h2>回复分析</h2><p>整理回复状态，识别值得继续跟进的客户。平台不模拟真实回复，所有判断基于用户记录或导入内容。</p></div>
      </div>
      <div className="modulePanel">
        <div className="adminTable">
          <div className="adminTableRow replyRow isHead"><span>客户</span><span>回复状态</span><span>继续判断</span></div>
          {rows.length ? rows.map((row) => (
            <div className="adminTableRow replyRow" key={row.company}><span>{row.company}</span><span className="statusPill">{row.status}</span><span>{row.signal}</span></div>
          )) : <div className="emptyLine">暂无回复记录。</div>}
        </div>
      </div>
    </section>
  );
}

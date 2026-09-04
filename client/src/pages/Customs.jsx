import { useState } from "react";

export function Customs() {
  const [fileName, setFileName] = useState("");
  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">07 · CUSTOMS DATA</p><h2>海关数据</h2><p>导入 CSV、TSV 或 Excel 后，按进口商、国家、产品、HS 编码、交易日期、交易次数和匹配分数筛选优先买家。</p></div>
      </div>
      <div className="moduleGrid">
        <section className="modulePanel">
          <h3>导入识别</h3>
          <label className="fileDrop">
            <input type="file" accept=".csv,.tsv,.xlsx,.xls" onChange={(event) => setFileName(event.target.files?.[0]?.name || "")} />
            <strong>{fileName || "选择 CSV、TSV 或 Excel 文件"}</strong>
            <span>导入后先展示识别结果，不会直接把所有记录写入客户台账。</span>
          </label>
        </section>
        <section className="modulePanel">
          <h3>优先买家筛选规则</h3>
          <ul className="plainList">
            <li>按公司聚合交易记录。</li>
            <li>结合产品关键词、目标市场和最近交易时间评分。</li>
            <li>重复公司合并整理，缺少官网或邮箱时标记为待补充。</li>
          </ul>
        </section>
      </div>
    </section>
  );
}

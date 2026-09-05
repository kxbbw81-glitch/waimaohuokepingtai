import { useState } from "react";
import { request } from "../api.js";

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = () => reject(reader.error || new Error("文件读取失败"));
    reader.readAsDataURL(file);
  });
}

function fileTypeOf(fileName) {
  const ext = fileName.split(".").pop()?.toLowerCase();
  return ["csv", "tsv", "xlsx", "xls"].includes(ext) ? ext : "csv";
}

export function Customs({ onError }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function submitImport() {
    if (!file) return;
    setLoading(true);
    setError("");
    try {
      const fileBase64 = await fileToBase64(file);
      const data = await request("/customs/imports", {
        method: "POST",
        body: { fileName: file.name, fileType: fileTypeOf(file.name), fileBase64 }
      });
      setResult(data);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    } finally {
      setLoading(false);
    }
  }

  const records = result?.records || [];
  const fields = result?.import?.recognizedFields || {};

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">07 · CUSTOMS DATA</p><h2>海关数据</h2><p>导入 CSV、TSV 或 Excel 后，按进口商、国家、产品、HS 编码、交易日期、交易次数和匹配分数筛选优先买家。</p></div>
      </div>
      <div className="moduleGrid">
        <section className="modulePanel">
          <h3>导入识别</h3>
          <label className="fileDrop">
            <input type="file" accept=".csv,.tsv,.xlsx,.xls" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            <strong>{file?.name || "选择 CSV、TSV 或 Excel 文件"}</strong>
            <span>导入后先展示识别结果，不会直接把所有记录写入客户台账。</span>
          </label>
          <div className="formActions" style={{ marginTop: 16 }}>
            <button className="go" type="button" disabled={!file || loading} onClick={submitImport}>{loading ? "正在识别" : "开始导入识别"}</button>
            {result && <span>已识别 {result.import.rowCount} 条，批次 {result.import.id}</span>}
          </div>
          {error && <p className="formError">{error}</p>}
          {result && (
            <div className="moduleNote">
              <b>已识别字段</b>
              <span>{Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join(" · ") || "未识别到标准字段"}</span>
            </div>
          )}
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

      {records.length > 0 && (
        <section className="modulePanel" style={{ marginTop: 16 }}>
          <h3>识别结果预览</h3>
          <table className="leadTable">
            <thead><tr><th>进口商</th><th>国家</th><th>产品</th><th>HS 编码</th><th>交易日期</th><th>次数</th><th>匹配分</th></tr></thead>
            <tbody>
              {records.slice(0, 12).map((record) => (
                <tr key={record.id}>
                  <td>{record.importerName}</td>
                  <td>{record.country}</td>
                  <td>{record.productName}</td>
                  <td>{record.hsCode || "-"}</td>
                  <td>{record.transactionDate || "-"}</td>
                  <td>{record.transactionCount}</td>
                  <td>{record.matchScore}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </section>
  );
}

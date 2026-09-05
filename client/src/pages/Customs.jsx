import { useEffect, useState } from "react";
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

// 海关数据（增长版模块）：本月用量条 + 三卡（导入 / 聚合筛选 / 优先买家）+ 说明条。
export function Customs({ plan, onError }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [imports, setImports] = useState([]);
  const [error, setError] = useState("");
  const quotas = plan?.quotas || {};
  const monthStart = new Date();
  monthStart.setDate(1);
  const monthStartStr = monthStart.toISOString().slice(0, 10);
  const usedThisMonth = imports
    .filter((item) => String(item.createdAt).slice(0, 10) >= monthStartStr)
    .reduce((sum, item) => sum + Number(item.rowCount || 0), 0);

  async function loadImports() {
    try {
      const data = await request("/customs/imports");
      setImports(data.imports || []);
    } catch {
      setImports([]);
    }
  }

  useEffect(() => { loadImports(); }, []);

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
      loadImports();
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
        <div><p className="eyebrow">CUSTOMS DATA · 增长版模块</p><h2>海关数据导入筛选</h2><p>导入 CSV、TSV 或 Excel，自动识别字段后按进口商、国家、产品、HS 编码与交易时间聚合筛选优先买家。</p></div>
      </div>

      <div className="usageStrip">
        {quotas.customsRecordsPerMonth === 0 ? (
          <span className="usageChip isLockedChip">🔒 海关数据 <b>增长版模块 · 能力预览</b></span>
        ) : quotas.customsRecordsPerMonth === null || quotas.customsRecordsPerMonth === undefined ? (
          <span className="usageChip">本月已导入 <b>{usedThisMonth} 条 · 不限量</b></span>
        ) : (
          <span className="usageChip">本月已导入 <b>{usedThisMonth} / {quotas.customsRecordsPerMonth} 条</b></span>
        )}
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className="exportCard">
              <strong>导入海关文件</strong>
              <small>支持 CSV / TSV / Excel，自动识别进口商名称、国家、产品、HS 编码、交易日期字段（中英文表头兼容）。</small>
              <label className="fileDrop">
                <input type="file" accept=".csv,.tsv,.xlsx,.xls" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <strong>{file?.name || "选择 CSV、TSV 或 Excel 文件"}</strong>
                <span>导入后先展示识别结果，不会直接写入客户台账。</span>
              </label>
              <button className="go" type="button" disabled={!file || loading} onClick={submitImport}>{loading ? "正在识别" : "开始导入识别"}</button>
            </div>
            <div className="exportCard">
              <strong>聚合筛选</strong>
              <small>按国家、品类、HS 编码与时间窗聚合进口商：按公司聚合交易记录，重复公司合并整理，缺少官网或邮箱时标记为待补充。</small>
              <button className="go" type="button" disabled>识别后可用</button>
            </div>
            <div className="exportCard">
              <strong>优先买家判断</strong>
              <small>结合产品关键词、目标市场和最近交易时间评分，生成优先联系排序。</small>
              <button className="go" type="button" disabled>识别后可用</button>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}
          {result && (
            <div className="gateRow unlocked">
              <span><b>已识别 {result.import.rowCount} 条</b>（批次 {result.import.id}）· 字段：{Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join(" · ") || "未识别到标准字段"}</span>
            </div>
          )}
          <div className={`gateRow ${quotas.customsRecordsPerMonth !== 0 ? "unlocked" : ""}`}>
            <span><b>海关数据属于增长版模块</b>：探客版不开放；增长版每月 3,000 条，转化版不限量。</span>
            {quotas.customsRecordsPerMonth === 0 && (
              <button className="upBtn" onClick={() => onError?.({ code: "UPGRADE_REQUIRED", upgrade: { requiredPlan: "growth", requiredPlanName: "增长版" }, message: "海关数据导入属于增长版模块。" })} type="button">升级增长版 →</button>
            )}
          </div>

          {records.length > 0 && (
            <table className="leadTable" style={{ marginTop: 14 }}>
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
                    <td><span className={`score ${Number(record.matchScore) >= 80 ? "a" : "b"}`}>{record.matchScore}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </section>
  );
}

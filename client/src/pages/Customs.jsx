import { useEffect, useState } from "react";
import { request, getToken } from "../api.js";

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

// 海关数据（增长版模块）：标准模板直读 + 行级校验 + 聚合筛选/优先买家排序。
export function Customs({ plan, onError }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [imports, setImports] = useState([]);
  const [error, setError] = useState("");
  const [filterCountry, setFilterCountry] = useState("");
  const [filterKeyword, setFilterKeyword] = useState("");
  const [sortBy, setSortBy] = useState("matchScore");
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

  async function downloadTemplate() {
    setError("");
    try {
      const response = await fetch("/api/customs/template", { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!response.ok) throw new Error("模板下载失败");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "海关数据导入模板.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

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

  const records = (result?.records || [])
    .filter((record) => !filterCountry.trim() || String(record.country).toLowerCase().includes(filterCountry.trim().toLowerCase()))
    .filter((record) => !filterKeyword.trim() || `${record.productName} ${record.importerName} ${record.hsCode || ""}`.toLowerCase().includes(filterKeyword.trim().toLowerCase()))
    .sort((a, b) => (sortBy === "matchScore" ? b.matchScore - a.matchScore : b.transactionCount - a.transactionCount));
  const fields = result?.import?.recognizedFields || {};

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">CUSTOMS DATA · 增长版模块</p><h2>海关数据导入筛选</h2><p>推荐使用平台标准模板填写后导入：固定 6 列表头直读，无需识别、不消耗额外额度；其他格式按中英文表头自动匹配。</p></div>
      </div>

      <div className="usageStrip">
        {quotas.customsRecordsPerMonth === 0 ? (
          <span className="usageChip isLockedChip">🔒 海关数据 <b>增长版模块 · 能力预览</b></span>
        ) : quotas.customsRecordsPerMonth === null || quotas.customsRecordsPerMonth === undefined ? (
          <span className="usageChip">本月已导入 <b>{usedThisMonth} 条 · 不限量</b></span>
        ) : (
          <span className="usageChip">本月已导入 <b>{usedThisMonth} / {quotas.customsRecordsPerMonth} 条</b></span>
        )}
        <span className="usageChip">标准模板 <b style={{ cursor: "pointer", textDecoration: "underline" }} onClick={downloadTemplate}>点击下载</b></span>
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className="exportCard">
              <strong>① 导入海关文件</strong>
              <small>
                方式一（推荐）：<b>下载标准模板</b> → 按固定 6 列填写（进口商名称/国家或地区/产品名称/HS编码/交易日期/交易数量）→ 直接导入，表头直读零匹配。<br />
                方式二：其他 CSV/TSV/Excel 按中英文表头自动匹配（可能出现字段识别不准）。
              </small>
              <label className="fileDrop">
                <input type="file" accept=".csv,.tsv,.xlsx,.xls" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <strong>{file?.name || "选择 CSV、TSV 或 Excel 文件"}</strong>
                <span>导入后先展示识别与校验结果，不会直接写入客户台账。</span>
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="go" type="button" onClick={downloadTemplate}>下载标准模板</button>
                <button className="go" type="button" disabled={!file || loading} onClick={submitImport} style={file && !loading ? {} : { opacity: 0.5 }}>{loading ? "正在导入" : "开始导入"}</button>
              </div>
            </div>
            <div className="exportCard">
              <strong>② 聚合筛选</strong>
              <small>导入后按国家、品类、HS 编码过滤记录，定位目标进口商。</small>
              <input placeholder="国家筛选（如 Netherlands）" value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)} disabled={!records.length} />
              <input placeholder="产品 / 公司 / HS 编码" value={filterKeyword} onChange={(e) => setFilterKeyword(e.target.value)} disabled={!records.length} />
            </div>
            <div className="exportCard">
              <strong>③ 优先买家判断</strong>
              <small>按匹配分或交易数量排序，优先联系高分买家；匹配分综合字段完整度与交易规模计算。</small>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} disabled={!records.length}>
                <option value="matchScore">按匹配分排序</option>
                <option value="transactionCount">按交易数量排序</option>
              </select>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}

          {result && (
            <div className="gateRow unlocked" style={{ flexDirection: "column", alignItems: "stretch", gap: 8 }}>
              <span>
                <b>导入完成</b>：{result.usedTemplate ? "✅ 标准模板直读（无需识别）" : "已按中英文表头自动匹配字段"} · 成功 {result.records.length} 条
                {result.skippedRows ? ` · 跳过空行 ${result.skippedRows} 条` : ""}
                {Object.keys(fields).length ? ` · 字段映射：${Object.entries(fields).map(([key, value]) => `${key}←${value}`).join("、")}` : ""}
              </span>
              {result.rowErrors?.length > 0 && (
                <div style={{ fontSize: 11.5, lineHeight: 1.8, color: "#8a5a12" }}>
                  <b>行级校验提示（前 {Math.min(20, result.rowErrors.length)} 条）：</b>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                    {result.rowErrors.map((rowError, index) => <li key={index}>第 {rowError.row} 行：{rowError.message}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}

          {records.length > 0 && (
            <table className="leadTable" style={{ marginTop: 14 }}>
              <thead><tr><th>进口商</th><th>国家</th><th>产品</th><th>HS 编码</th><th>交易日期</th><th>次数</th><th>匹配分</th></tr></thead>
              <tbody>
                {records.slice(0, 20).map((record) => (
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

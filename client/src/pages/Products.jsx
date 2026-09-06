import { useEffect, useState } from "react";
import { request, getToken } from "../api.js";

// 产品库（页面内升级）：标准模板下载 + 批量导入（直读+行级校验）+ 手工维护。
// 数量配额：探客 20 / 增长 200 / 转化不限（服务层强制）。
export function Products({ plan, onError }) {
  const [products, setProducts] = useState([]);
  const [keyword, setKeyword] = useState("");
  const [form, setForm] = useState({ name: "", productCode: "", category: "", applications: "", advantages: "", supplyPrice: "", price: "", moq: "", deliveryDays: "", certifications: "", imageUrl: "", remarks: "" });
  const [file, setFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const quotas = plan?.quotas || {};
  const limit = quotas.productLimit;

  async function load() {
    try {
      const data = await request("/products");
      setProducts(data.products || []);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  useEffect(() => { load(); }, []);

  async function downloadTemplate() {
    try {
      const response = await fetch("/api/products/template", { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!response.ok) throw new Error("模板下载失败");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "产品库导入模板.xlsx";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function importProducts() {
    if (!file) return;
    setImporting(true);
    setError("");
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
        reader.onerror = () => reject(reader.error || new Error("文件读取失败"));
        reader.readAsDataURL(file);
      });
      const data = await request("/products/import", { method: "POST", body: { fileName: file.name, fileBase64: base64 } });
      setImportResult(data);
      setMessage(`已导入 ${data.products.length} 个产品。`);
      setFile(null);
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    } finally {
      setImporting(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      await request("/products", { method: "POST", body: { ...form, keywords: form.name } });
      setForm({ name: "", productCode: "", category: "", applications: "", advantages: "", supplyPrice: "", price: "", moq: "", deliveryDays: "", certifications: "", imageUrl: "", remarks: "" });
      setMessage("产品已加入产品库。");
      load();
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  const visible = products.filter((product) => !keyword.trim() || `${product.name} ${product.category} ${product.productCode} ${product.keywords}`.toLowerCase().includes(keyword.trim().toLowerCase()));

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">PRODUCT LIBRARY · 页面内升级</p><h2>产品库</h2><p>产品资料是 AI 沟通、开发信、报价与知识库的数据底座；按标准模板批量导入，也可手工维护。</p></div>
      </div>

      <div className="usageStrip">
        <span className="usageChip">产品数量 <b>{products.length} / {limit === null || limit === undefined ? "不限量" : limit}</b></span>
        <span className="usageChip">数量口径 <b>探客 20 · 增长 200 · 转化不限</b></span>
        <span className="usageChip">标准模板 <b style={{ cursor: "pointer", textDecoration: "underline" }} onClick={downloadTemplate}>点击下载</b></span>
      </div>

      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className="exportCard">
              <strong>① 下载标准模板</strong>
              <small>13 列：产品名称/编码/类目/规格参数/核心卖点/特点工艺/供货价/零售价/MOQ/交期/认证/图片/备注。按模板填写后导入即直读，无需识别。</small>
              <button className="go" onClick={downloadTemplate} type="button">下载模板</button>
            </div>
            <div className="exportCard">
              <strong>② 批量导入</strong>
              <small>选择按模板填好的 Excel 导入；自动生成缺失的 PRD 编码，重复编码与空名称行会逐行提示。</small>
              <label className="fileDrop">
                <input type="file" accept=".xlsx,.xls,.csv" onChange={(event) => setFile(event.target.files?.[0] || null)} />
                <strong>{file?.name || "选择产品模板文件"}</strong>
              </label>
              <button className="go" disabled={!file || importing} onClick={importProducts} type="button">{importing ? "导入中…" : "开始导入"}</button>
            </div>
            <div className="exportCard">
              <strong>③ 知识库联动</strong>
              <small>产品库内容会自动进入「产品知识库」，供 AI 智能沟通与回复生成引用。知识库检索为增长版能力。</small>
              <span className="usageChip">产品 → 知识条目 1:1</span>
            </div>
          </div>
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
          {importResult && importResult.rowErrors?.length > 0 && (
            <div className="gateRow unlocked">
              <span><b>导入校验提示（前 20 条）：</b>{importResult.rowErrors.map((e2) => `第 ${e2.row} 行 ${e2.message}`).join("；")}</span>
            </div>
          )}

          <form className="ledgerFormV2" style={{ marginTop: 16 }} onSubmit={submit}>
            <label><span>产品名称 *</span><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label><span>类目</span><input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="按摩健康 / 电子…" /></label>
            <label><span>产品编码（留空自动生成）</span><input value={form.productCode} onChange={(e) => setForm({ ...form, productCode: e.target.value })} placeholder="PRD-…" /></label>
            <label style={{ gridColumn: "1 / -1" }}><span>规格参数</span><input value={form.applications} onChange={(e) => setForm({ ...form, applications: e.target.value })} placeholder="气泵+气囊+3档力度；PU革面…" /></label>
            <label style={{ gridColumn: "1 / -1" }}><span>核心卖点</span><input value={form.advantages} onChange={(e) => setForm({ ...form, advantages: e.target.value })} placeholder="折叠便携；静音；CE 认证…" /></label>
            <label><span>供货价（内部）</span><input type="number" step="0.01" value={form.supplyPrice} onChange={(e) => setForm({ ...form, supplyPrice: e.target.value })} /></label>
            <label><span>建议零售价</span><input type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
            <label><span>MOQ</span><input value={form.moq} onChange={(e) => setForm({ ...form, moq: e.target.value })} placeholder="100 pcs" /></label>
            <label><span>交期（天）</span><input type="number" min="1" value={form.deliveryDays} onChange={(e) => setForm({ ...form, deliveryDays: e.target.value })} /></label>
            <label><span>认证标准</span><input value={form.certifications} onChange={(e) => setForm({ ...form, certifications: e.target.value })} placeholder="CE,RoHS" /></label>
            <label><span>图片链接</span><input value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} /></label>
            <label style={{ gridColumn: "1 / -1" }}><span>备注</span><input value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></label>
            <div style={{ gridColumn: "1 / -1" }}>
              <button className="primaryButton" type="submit">加入产品库</button>
            </div>
          </form>
        </div>
      </section>

      <section className="modulePanel" style={{ marginTop: 18 }}>
        <div className="panelHead">
          <div><p className="eyebrow">CATALOG</p><h2>产品清单</h2></div>
          <input placeholder="搜索产品 / 编码 / 类目" value={keyword} onChange={(e) => setKeyword(e.target.value)} style={{ minHeight: 34, padding: "0 10px", border: "1px solid var(--line-strong)", borderRadius: 5, fontSize: 12 }} />
        </div>
        <div className="panelBody">
          {visible.length ? (
            <div className="leadCards">
              {visible.map((product, index) => (
                <article className="leadCard" key={product.id}>
                  <header className="lcHead">
                    <span className="lcNum">{String(index + 1).padStart(2, "0")}</span>
                    <div className="lcTitle">
                      <span className="lcLoc">{product.category} · {product.productCode || "编码自动"}</span>
                      <h3>{product.name}</h3>
                      <p className="lcIntro">{product.applications || "规格参数待补充"}</p>
                    </div>
                    <div className="lcScores">
                      {product.supplyPrice !== null && product.supplyPrice !== undefined && <span className="scoreBadge alt">供货 ${product.supplyPrice}</span>}
                      {product.price !== null && product.price !== undefined && <span className="scoreBadge">零售 ${product.price}</span>}
                    </div>
                  </header>
                  <div className="lcBody">
                    <section className="lcCell">
                      <h4>核心卖点</h4>
                      <p>{product.advantages || "待补充"}</p>
                    </section>
                    <section className="lcCell">
                      <h4>商务信息</h4>
                      <p>MOQ：{product.moq || "待定"} · 交期：{product.deliveryDays ? product.deliveryDays + " 天" : "待定"}</p>
                      <p>认证：{product.certifications || "—"}</p>
                    </section>
                    <section className="lcCell">
                      <h4>知识库</h4>
                      <p className="lcHint">该产品的参数/卖点已进入知识库检索范围，AI 沟通与回复生成会自动引用。</p>
                    </section>
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="mutedCopy">{products.length ? "没有匹配的产品。" : "产品库为空。下载标准模板批量导入，或用上方表单手工添加。"}</p>}
        </div>
      </section>
    </section>
  );
}

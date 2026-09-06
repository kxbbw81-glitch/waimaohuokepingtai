import { useState } from "react";
import { getToken } from "../api.js";

// 导出中心（页面内升级）：CSV 全套餐 → 专业 Excel 增长版专属 → 飞书转化版。
export function Exports({ plan, leads, onError }) {
  const features = plan?.features || {};
  const isAdmin = plan?.isAdmin;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function allow(feature) {
    return isAdmin || features[feature];
  }

  async function downloadCsv() {
    setError("");
    try {
      const response = await fetch("/api/exports/csv", { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!response.ok) throw new Error("CSV 导出失败");
      const blob = await response.blob();
      triggerDownload(blob, `客户线索-${new Date().toISOString().slice(0, 10)}.csv`);
      setMessage(`已导出 ${leads.length || ""} 条客户线索 CSV（含中文 BOM）。`);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function exportExcel() {
    setError("");
    try {
      const response = await fetch("/api/exports/excel", { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.message || "Excel 导出失败");
      }
      const blob = await response.blob();
      triggerDownload(blob, `专业客户工作簿-${new Date().toISOString().slice(0, 10)}.xlsx`);
      setMessage("专业 Excel 工作簿已生成：客户台账、跟进计划、开发信记录 3 个 Sheet，含筛选与公式模板。");
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function initFeishuTable() {
    setError("");
    try {
      const response = await fetch("/api/exports/feishu/init", {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
        body: "{}"
      });
      const payload = await response.json();
      if (!response.ok || payload.code !== 0) throw new Error(payload.message || "初始化失败");
      setMessage(payload.data.degraded
        ? `已生成建表方案（演示模式）：${payload.data.reason}`
        : `飞书数据表「${payload.data.tableName}」已自动创建，table_id 已保存，可直接同步。`);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  async function exportFeishu() {
    setError("");
    try {
      const response = await fetch("/api/exports/feishu", {
        method: "POST",
        headers: { Authorization: `Bearer ${getToken()}`, "Content-Type": "application/json" },
        body: "{}"
      });
      const payload = await response.json();
      if (!response.ok || payload.code !== 0) throw new Error(payload.message || "飞书同步失败");
      setMessage(payload.data.degraded
        ? `飞书未配置，已保留 Mock 同步：${payload.data.synced} 条客户；原因：${payload.data.reason}`
        : `已真实同步 ${payload.data.synced} 条客户到飞书多维表格：${payload.data.bitable}`);
    } catch (err) {
      setError(err.message);
      onError?.(err);
    }
  }

  const excelReplaced = !allow("excel_export") && (isAdmin || plan?.key === "conversion");

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">EXPORT CENTER · 页面内升级</p><h2>导出中心</h2><p>三级资产出口：CSV 基础导出 → 专业 Excel 工作簿（增长版）→ 飞书智能表格（转化版）。</p></div>
      </div>
      <section className="modulePanel">
        <div className="panelBody">
          <div className="exportGrid">
            <div className="exportCard">
              <strong>CSV 基础导出</strong>
              <small>客户线索与台账导出 CSV（含中文 BOM，Excel 打开不乱码）。全套餐可用。</small>
              <button className="go" onClick={downloadCsv} type="button">导出 CSV</button>
            </div>
            <div className={`exportCard ${allow("excel_export") ? "" : "isLockedCard"}`}>
              <strong>专业 Excel 工作簿</strong>
              <small>含筛选与公式模板的多 Sheet 工作簿，适合沉淀客户资产。增长版专属；转化版由飞书同步替代。</small>
              {allow("excel_export")
                ? <button className="go" onClick={exportExcel} type="button">生成工作簿</button>
                : excelReplaced
                  ? <span className="usageChip">已由<b>飞书智能表格</b>同步替代</span>
                  : <button className="lockTag" onClick={() => onError?.(upgradeError("专业 Excel 工作簿", "growth"))} type="button">🔒 增长版</button>}
            </div>
            <div className={`exportCard ${allow("feishu_export") ? "" : "isLockedCard"}`}>
              <strong>飞书智能表格</strong>
              <small>一键写入 / 同步线索与台账到飞书多维表格，团队实时协作。转化版专属。</small>
              {allow("feishu_export")
                ? <button className="go" onClick={exportFeishu} type="button">开始同步</button>
                : <button className="lockTag" onClick={() => onError?.(upgradeError("飞书智能表格", "conversion"))} type="button">🔒 转化版</button>}
            </div>
          </div>
          {error && <p className="formError">{error}</p>}
          {message && <p className="saveToast">{message}</p>}
        </div>
      </section>
    </section>
  );
}

function upgradeError(label, planName) {
  return { code: "UPGRADE_REQUIRED", upgrade: { requiredPlanName: planName }, message: `「${label}」属于${planName === "growth" ? "增长版" : "转化版"}，升级后解锁。` };
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

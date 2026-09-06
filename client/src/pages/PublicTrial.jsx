import { useEffect, useState } from "react";
import { request } from "../api.js";

// 套餐与公开体验：从 /api/plans 读取三档配置，不再写死文案。
export function PublicTrial({ currentPlanKey, isAdmin }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    request("/plans").then(setData).catch(() => setData(null));
  }, []);

  const plans = data?.plans || [];
  const feats = {
    explorer: [["不限量客户开发", true], ["WebSearch 全网搜索", true], ["基础核验 + 轻量背调 90 次/月", true], ["AI 开发信（默认模板）", true], ["CSV 导出", true], ["客户台账 500 条", true], ["跟进基础记录", true], ["个性化开发信 / 报价", false], ["海关 / Excel / 发信", false]],
    growth: [["含探客版全部能力", true], ["3 套获客 Skill", true], ["个性化 AI 开发信", true], ["轻量背调 900 次/月", true], ["基础报价单", true], ["跟进自动提醒", true], ["海关数据 3,000 条/月", true], ["专业 Excel 工作簿", true], ["发信 / AI 收件箱", false]],
    conversion: [["含增长版全部能力", true], ["全 6 套获客 Skill", true], ["深度背调不限量", true], ["高级报价 AI 核价", true], ["一键发信 100 封/日", true], ["5 邮箱 + AI 收件箱", true], ["飞书智能表格同步（替代 Excel）", true], ["5 人团队（预留）", true], ["30 天售后 · 1对1 培训 · 季度回访", true]]
  };
  const rows = [
    ["定位", ["个人起步", "稳定获客业务", "团队 / 高客单闭环"]],
    ["单任务批量上限", ["20 家 / 次", "100 家 / 次", "500 家 / 次"]],
    ["并发任务数", ["1 个", "3 个", "10 个"]],
    ["获客 Skill", ["1 套 WebSearch", "3 套 +海关/社媒", "全 6 套"]],
    ["客户背调", ["基础核验 + 轻量 90 次/月", "轻量背调 900 次/月", "轻量不限 + 深度背调不限量"]],
    ["AI 开发信", ["默认模板", "个性化定制", "超级个性化 + A/B"]],
    ["外贸报价", ["—", "基础报价单", "高级报价 AI 核价"]],
    ["产品库", ["20 个", "200 个", "不限量"]],
  ["产品知识库（RAG）", ["—", "✓ RAG 检索", "✓ RAG 检索"]],
  ["AI 智能沟通", ["免费档", "✓ 含免费档", "✓ 含免费档（服务费另购）"]],
  ["CSV 导出", [true, true, true]],
    ["专业 Excel 工作簿", [false, "✓ 含筛选与公式模板", "由飞书同步替代"]],
    ["导出飞书智能表格", [false, false, true]],
    ["海关数据导入", ["—", "3,000 条/月", "不限量"]],
    ["客户台账", ["500 条", "5,000 条", "不限量"]],
    ["跟进计划", ["基础记录", "完整 + 自动提醒", "完整 + 提醒 + 团队共享"]],
    ["一键发送邮件", [false, false, "100 封 / 日"]],
    ["AI 收件箱 / 回复分析", [false, false, true]],
    ["团队成员", ["1 人", "1 人", "5 人（预留）"]],
    ["售后支持", ["3 天安装排障", "7 天安装 + 远程培训 + 配置支持", "30 天售后 · 1对1 操作培训 · 季度回访 · 工作日远程支持"]]
  ];

  return (
    <section className="view">
      <div className="viewHeading">
        <div><p className="eyebrow">PLANS & PUBLIC TRIAL</p><h2>套餐与公开体验</h2><p>本地部署一次性买断，数据保存在用户自己的电脑。是否可用由套餐与角色决定，锁定的是尚未购买的业务阶段，不是已有工作流。</p></div>
        {currentPlanKey && !isAdmin && <span className="panelStatus">当前套餐：{plans.find((plan) => plan.key === currentPlanKey)?.name || currentPlanKey}</span>}
      </div>

      <div className="pricingGrid">
        {(plans.length ? plans : [
          { key: "explorer", name: "探客版", price: 299, tagline: "个人起步，跑通「找客户 → 发开发信」" },
          { key: "growth", name: "增长版", price: 599, tagline: "稳定获客业务，把线索变成可管理、可跟进的客户池" },
          { key: "conversion", name: "转化版", price: 999, tagline: "团队 / 高客单，获客到成单的完整闭环" }
        ]).map((plan) => (
          <article key={plan.key} className={`priceCard ${currentPlanKey === plan.key ? "current" : ""} ${plan.key === "growth" ? "reco" : ""}`}>
            {plan.key === "growth" && <span className="ribbon">主推 · 多数外贸人的选择</span>}
            {currentPlanKey === plan.key && <span className="ribbon" style={{ background: "var(--accent)" }}>当前套餐</span>}
            <div className="pName"><strong>{plan.name}</strong></div>
            <div className="pPrice">¥{plan.price}<small> 一次性买断 · 本地部署</small></div>
            <p className="pTag">{plan.tagline}</p>
            <ul>{feats[plan.key]?.map(([text, ok]) => <li key={text} className={ok ? "" : "no"}><b>{ok ? "✓" : "—"}</b>{text}</li>)}</ul>
          </article>
        ))}
      </div>

      <section className="modulePanel">
        <div className="panelHead"><div><p className="eyebrow">FULL COMPARISON</p><h2>三档功能逐项对比</h2></div><span className="panelStatus">配额为建议值，可按开发进度调整</span></div>
        <div className="panelBody" style={{ overflowX: "auto" }}>
          <table className="compareTable">
            <thead><tr><th>对比维度</th><th>探客版 ¥299</th><th>增长版 ¥599</th><th>转化版 ¥999</th></tr></thead>
            <tbody>
              {rows.map(([dim, values]) => (
                <tr key={dim}>
                  <td>{dim}</td>
                  {values.map((value, index) => (
                    <td key={index} className={index === 1 ? "hl" : ""}>
                      {value === true ? <span className="yes">✓</span> : value === false ? <span className="no">—</span> : value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="modulePanel">
        <div className="panelHead"><div><p className="eyebrow">DEPLOYMENT</p><h2>本地部署与数据说明</h2></div></div>
        <div className="panelBody" style={{ color: "var(--muted)", fontSize: 12.5, lineHeight: 1.9 }}>
          平台采用本地部署，客户台账、邮箱配置及主要设置保存在用户自己的电脑中。AI 功能可复用本机已登录的 Codex，也可连接 OpenAI、DeepSeek、通义、Ollama 等兼容接口。「不限量」指平台对客户开发总量不设限，实际效果受自配 AI 模型与搜索服务额度影响。背调由获客 skill 调用客户自配 API 执行。所有邮件发送动作必须人工确认。升级由管理员在后台为账号分配套餐。
        </div>
      </section>
    </section>
  );
}

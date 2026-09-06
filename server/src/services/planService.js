// 套餐单源配置：299 探客版 / 599 增长版 / 999 转化版。
// PLANS 决定"每档能用多少"（数值配额）与"怎么展示"（文案）。
// FEATURES 决定"功能属于哪一档"：前端导航/路由守卫与后端 requireCapability 中间件共用，
// excel_export 带 maxPlan 表示区间能力（仅增长版），转化版由 feishu_export 替代。
// admin 角色绕过全部判定，拥有所有能力。

export const PLAN_ORDER = ["explorer", "growth", "conversion"];

export const PLANS = {
  explorer: {
    key: "explorer",
    name: "探客版",
    price: 299,
    rank: 1,
    tagline: "个人起步，跑通「找客户 → 发开发信」",
    audience: "外贸新手、SOHO、试水期",
    highlight: "299 元无限开发客户，自动生成开发信，先把获客第一步跑起来。",
    supportDesc: "3 天安装排障",
    quotas: {
      maxBatchSize: 20,
      concurrentTasks: 1,
      customerLedgerLimit: 500,
      customsRecordsPerMonth: 0,
      mailboxLimit: 0,
      dailySendLimit: 0,
      teamMembers: 1,
      supportDays: 3,
      skillCount: 1,
      liteResearchPerMonth: 90
    }
  },
  growth: {
    key: "growth",
    name: "增长版",
    price: 599,
    rank: 2,
    tagline: "稳定获客业务，把线索变成可管理、可跟进的客户池",
    audience: "已有稳定询盘与出货、需要系统化跟进的中小外贸商",
    highlight: "3 套获客 Skill、个性化开发信、基础报价、跟进提醒、专业 Excel 与海关数据，把线索管成客户池。",
    supportDesc: "7 天安装 + 远程培训 + 配置支持",
    quotas: {
      maxBatchSize: 100,
      concurrentTasks: 3,
      customerLedgerLimit: 5000,
      customsRecordsPerMonth: 3000,
      mailboxLimit: 0,
      dailySendLimit: 0,
      teamMembers: 1,
      supportDays: 7,
      skillCount: 3,
      liteResearchPerMonth: 900
    }
  },
  conversion: {
    key: "conversion",
    name: "转化版",
    price: 999,
    rank: 3,
    tagline: "团队 / 高客单，获客到成单的完整闭环",
    audience: "多业务线外贸团队、追求从获客到成单全流程提效",
    highlight: "深度背调、高级报价、一键发信、AI 收件箱与回复分析、飞书表格同步、5 人团队，从获客到成单一站式。",
    supportDesc: "30 天售后 · 1对1 操作培训 · 季度回访",
    quotas: {
      maxBatchSize: 500,
      concurrentTasks: 10,
      customerLedgerLimit: null,
      customsRecordsPerMonth: null,
      mailboxLimit: 5,
      dailySendLimit: 100,
      teamMembers: 5,
      supportDays: 30,
      skillCount: 6,
      liteResearchPerMonth: null
    }
  }
};

// 功能权限表：key → 最低套餐（maxPlan 可选，构成区间能力）。
export const FEATURES = {
  task_create: { label: "客户开发任务", minPlan: "explorer" },
  lead_export_csv: { label: "客户线索导出", minPlan: "explorer" },
  customer_ledger: { label: "客户台账", minPlan: "explorer" },
  followup_basic: { label: "跟进计划", minPlan: "explorer" },
  ai_outreach: { label: "AI 开发信", minPlan: "explorer" },
  followup_reminders: { label: "跟进自动提醒", minPlan: "growth" },
  customs_import: { label: "海关数据导入筛选", minPlan: "growth" },
  lite_research: { label: "轻量背调", minPlan: "explorer" },
  quote_basic: { label: "外贸报价（基础报价单）", minPlan: "growth" },
  quote_advanced: { label: "高级报价（AI 核价 / 多币种）", minPlan: "conversion" },
  excel_export: { label: "专业 Excel 工作簿", minPlan: "growth", maxPlan: "growth" },
  feishu_export: { label: "导出到飞书智能表格", minPlan: "conversion" },
  email_send: { label: "邮件发送", minPlan: "conversion" },
  multi_mailbox: { label: "多邮箱切换", minPlan: "conversion" },
  inbox_ai: { label: "AI 收件箱 / 回复分析", minPlan: "conversion" },
  deep_research: { label: "深度背调", minPlan: "conversion" },
  product_library: { label: "产品库", minPlan: "explorer" },
  product_knowledge_base: { label: "产品知识库（RAG 检索）", minPlan: "growth" },
  ai_assistant: { label: "AI 智能沟通助手（免费档）", minPlan: "explorer" },
  skill_tier_growth: { label: "增长版获客 Skill（海关/社媒/深度核验）", minPlan: "growth" },
  skill_tier_conversion: { label: "全部 6 套获客 Skill", minPlan: "conversion" }
};

export function getPlan(key) {
  return PLANS[key] || PLANS.explorer;
}

export function hasFeature(user, featureKey) {
  if (!user) return false;
  if (user.role === "admin") return true;
  const feature = FEATURES[featureKey];
  if (!feature) return false;
  const rank = getPlan(user.plan).rank;
  if (feature.maxPlan) return rank >= getPlan(feature.minPlan).rank && rank <= getPlan(feature.maxPlan).rank;
  return rank >= getPlan(feature.minPlan).rank;
}

export function requiredPlanFor(featureKey) {
  return getPlan(FEATURES[featureKey]?.minPlan);
}

export function planQuotas(user) {
  if (!user) return PLANS.explorer.quotas;
  if (user.role === "admin") return PLANS.conversion.quotas;
  return getPlan(user.plan).quotas;
}

// 前端登录态消费：三档展示 + 当前档配额 + 全功能开关表
export function planView(user) {
  const plan = user?.role === "admin" ? PLANS.conversion : getPlan(user?.plan);
  return {
    key: plan.key,
    name: plan.name,
    price: plan.price,
    rank: plan.rank,
    tagline: plan.tagline,
    supportDesc: plan.supportDesc,
    quotas: plan.quotas,
    isAdmin: user?.role === "admin",
    features: Object.fromEntries(Object.keys(FEATURES).map((key) => [key, hasFeature(user, key)]))
  };
}

// 导航：三段分组 + 三级呈现。
// module = 完全锁定型（无权限 → 菜单带锁 + 套餐标签，点击弹升级引导）
// 其余为正常进入或页面内升级型（菜单永不加锁，页内显示用量与锁定说明）。
export const navGroups = [
  { group: "获客", items: [
    { key: "dashboard", label: "工作台", icon: "⌂" },
    { key: "tasks", label: "客户开发", icon: "⚡" },
    { key: "leads", label: "客户线索", icon: "◎" },
    { key: "research", label: "深度背调", icon: "◈", module: "deep_research" },
    { key: "customs", label: "海关数据", icon: "▦", module: "customs_import" }
  ]},
  { group: "经营", items: [
    { key: "outreach", label: "开发信", icon: "✉" },
    { key: "followups", label: "跟进日程", icon: "☑" },
    { key: "ledger", label: "客户台账", icon: "▤" },
    { key: "inbox", label: "AI 收件箱", icon: "◔", module: "inbox_ai" }
  ]},
  { group: "转化", items: [
    { key: "quote", label: "外贸报价", icon: "¥", module: "quote_basic" },
    { key: "send", label: "邮件发送", icon: "➤", module: "email_send" }
  ]},
  { group: "AI 智能沟通", items: [
    { key: "assistant", label: "沟通助手", icon: "✦", paidService: true }
  ]},
  { group: "产品", items: [
    { key: "products", label: "产品库", icon: "▦" },
    { key: "knowledge", label: "产品知识库", icon: "◈", module: "product_knowledge_base" }
  ]},
  { group: "工具", items: [
    { key: "exports", label: "导出中心", icon: "⇩" },
    { key: "profile", label: "企业与 AI 设置", icon: "⚙" }
  ]},
  { group: "账户", items: [
    { key: "trial", label: "套餐与公开体验", icon: "◆" }
  ]}
];

export const navItems = navGroups.flatMap((group) => group.items);

// 完全锁定模块所需套餐标签（仅展示用；硬门禁在后端 requireCapability）。
export const MODULE_PLAN_LABEL = {
  deep_research: "转化版",
  customs_import: "增长版",
  quote_basic: "增长版",
  email_send: "转化版",
  inbox_ai: "转化版",
  product_knowledge_base: "增长版"
};

export const viewMeta = {
  dashboard: ["工作台 · AI SALES COMMAND CENTER"],
  tasks: ["客户开发 · DEVELOPMENT TASKS"],
  leads: ["客户线索 · VERIFIED PROSPECTS"],
  research: ["深度背调 · DEEP RESEARCH"],
  customs: ["海关数据 · CUSTOMS DATA"],
  outreach: ["开发信 · EVIDENCE-BASED OUTREACH"],
  followups: ["跟进日程 · FOLLOW-UP CALENDAR"],
  ledger: ["客户台账 · CUSTOMER LEDGER"],
  inbox: ["AI 收件箱 · REPLY INTELLIGENCE"],
  products: ["产品库 · PRODUCT LIBRARY"],
  knowledge: ["产品知识库 · PRODUCT KNOWLEDGE BASE"],
  assistant: ["AI 智能沟通 · COMMUNICATION ASSISTANT"],
  quote: ["外贸报价 · QUOTATION"],
  send: ["邮件发送 · EMAIL SENDING"],
  exports: ["导出中心 · EXPORT CENTER"],
  profile: ["企业与 AI 设置 · COMPANY & AI SETTINGS"],
  trial: ["套餐与公开体验 · PLANS & PUBLIC TRIAL"],
  admin: ["管理员后台 · ADMIN OPERATIONS"]
};

// 升级引导弹窗用三档摘要（完整配置以 /api/plans 为准）。
export const PLAN_INFO = [
  { key: "explorer", name: "探客版", price: 299, blurb: "单次 20 家 · 1 套 Skill · 轻量背调 90 次/月" },
  { key: "growth", name: "增长版", price: 599, blurb: "单次 100 家 · 3 套 Skill · 背调 900 次/月 · Excel" },
  { key: "conversion", name: "转化版", price: 999, blurb: "单次 500 家 · 全 6 套 · 深度背调 · 发信闭环" }
];

// 假日配置（氛围条与节日待办；与后端 workbenchService 内置表同源维护）。
export const OUR_HOLIDAY = { name: "国庆节 + 中秋假期", start: "2026-10-01", end: "2026-10-08" };
export const COUNTRY_HOLIDAYS = [
  { key: "us", name: "美国", holiday: "劳动节 Labor Day", date: "2026-09-07",
    advice: ["客户回复延迟 1–3 天，报价与样品确认安排在节前", "尾程物流节内放缓，交期答复预留缓冲", "节后首日是跟进黄金点"] },
  { key: "uk", name: "英国", holiday: "夏末银行假日", date: "2026-08-31",
    advice: ["放假期间客户不回复、物流停摆，报价 / 签单 / 催款提前", "在途订单交期做好预期管理", "放假前是催单、发货、节日营销的黄金窗口"] },
  { key: "de", name: "德国", holiday: "德国统一日", date: "2026-10-03",
    advice: ["订单与交期确认放在节前，避免节内催单", "假期多为邮件自动回复，节后 1–2 天再集中触达"] },
  { key: "ae", name: "阿联酋", holiday: "阿联酋国庆日", date: "2026-12-02",
    advice: ["清关与港口作业可能延迟，在途订单提前沟通", "节日问候营销合适，注意文化表达边界"] },
  { key: "in", name: "印度", holiday: "排灯节 Diwali", date: "2026-11-08",
    advice: ["节前 2 周是备货与决策高峰，报价与订单确认赶在节前", "节日期间适合祝福邮件，避免催款内容"] }
];

export const DAILY_QUOTES = [
  "今天联系的客户，是明年今天的订单。",
  "先核验、再联系：值得跟的客户不怕慢。",
  "开发信写证据，不写形容词。",
  "跟进 7 次以内成的单，多数在第 3 次回复。",
  "把每个 A 级客户当成一条产线来经营。",
  "报价前的背调，比报价后的谈判更值钱。"
];

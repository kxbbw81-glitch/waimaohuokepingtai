export const navItems = [
  ["dashboard", "01", "工作台", false],
  ["leads", "02", "客户线索", false],
  ["tasks", "03", "开发任务", false],
  ["followups", "04", "跟进日程", true],
  ["outreach", "05", "开发信", false],
  ["replies", "06", "回复分析", true],
  ["customs", "07", "海关数据", true],
  ["trial", "08", "公开体验", false]
];

export const viewMeta = {
  dashboard: ["AI SALES COMMAND CENTER", "工作台"],
  leads: ["VERIFIED PROSPECTS", "客户线索"],
  tasks: ["RESEARCH OPERATIONS", "开发任务"],
  followups: ["FOLLOW-UP CALENDAR", "跟进日程"],
  outreach: ["EVIDENCE-BASED OUTREACH", "开发信"],
  replies: ["REPLY INTELLIGENCE", "回复分析"],
  customs: ["CUSTOMS DATA", "海关数据"],
  trial: ["PUBLIC TRIAL", "公开体验"],
  profile: ["COMPANY PROFILE", "公司资料"],
  admin: ["ADMIN OPERATIONS", "管理员后台"]
};

export const statusMap = {
  queued: "排队中",
  researching: "检索公开网页",
  verifying: "核验企业与证据",
  writing: "生成开发信",
  completed: "已完成 20 家",
  cancelled: "已取消"
};

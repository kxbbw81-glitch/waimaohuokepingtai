const FEISHU_BASE_URL = "https://open.feishu.cn/open-apis/bitable/v1";

function configured(settings = {}) {
  return Boolean(settings.feishu_app_token && settings.feishu_table_id && settings.feishu_access_token);
}

function toFeishuFields(customer) {
  return {
    "客户名称": customer.company,
    "国家或地区": customer.country,
    "官网": customer.website,
    "公开邮箱": customer.contactEmail,
    "客户等级": customer.grade,
    "开发阶段": customer.stage,
    "匹配度": Number(customer.fitScore || 0),
    "可信度": Number(customer.confidenceScore || 0),
    "下一步行动": customer.nextAction
  };
}

async function syncCustomers(settings, customers) {
  if (!configured(settings)) {
    return {
      synced: customers.length,
      bitable: "https://mock.feishu.cn/bitable/workbench-demo",
      tables: ["客户台账"],
      mode: "mock",
      degraded: true,
      reason: "飞书 app_token、table_id 或访问 token 未配置，已保留本地 mock 同步。"
    };
  }

  const records = customers.map((customer) => ({ fields: toFeishuFields(customer) }));
  const url = `${FEISHU_BASE_URL}/apps/${encodeURIComponent(settings.feishu_app_token)}/tables/${encodeURIComponent(settings.feishu_table_id)}/records/batch_create`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.feishu_access_token}`,
      "Content-Type": "application/json; charset=utf-8"
    },
    body: JSON.stringify({ records })
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.code !== 0) {
    const message = payload?.msg || payload?.message || response.statusText || "飞书同步失败";
    throw Object.assign(new Error(`飞书 Bitable 同步失败：${message}`), { status: 502 });
  }

  return {
    synced: records.length,
    bitable: `feishu-bitable://${settings.feishu_app_token}/${settings.feishu_table_id}`,
    tables: ["客户台账"],
    mode: "feishu_bitable",
    degraded: false,
    responseCode: payload.code
  };
}

// 一键初始化：按客户台账字段自动建表（字段类型 1=文本 2=数字 3=单选）。
const LEDGER_TABLE_FIELDS = [
  { field_name: "客户名称", type: 1 },
  { field_name: "客户编码", type: 1 },
  { field_name: "国家或地区", type: 1 },
  { field_name: "开发阶段", type: 3, property: { options: [
    { name: "新线索" }, { name: "已筛选" }, { name: "待开发" }, { name: "已联系" },
    { name: "已回复" }, { name: "已报价" }, { name: "已成交" }
  ] } },
  { field_name: "评分", type: 2 },
  { field_name: "可信度", type: 2 },
  { field_name: "对接人", type: 1 },
  { field_name: "联系方式", type: 1 },
  { field_name: "公开邮箱", type: 1 },
  { field_name: "官网", type: 1 },
  { field_name: "下一步行动", type: 1 },
  { field_name: "备注", type: 1 }
];

async function initializeTable(settings = {}, tableName = "客户台账") {
  if (!settings.feishu_app_token || !settings.feishu_access_token) {
    return {
      mode: "mock",
      degraded: true,
      tableId: "tbl-auto-demo",
      tableName,
      reason: "未配置飞书 app_token 与访问 token：已按台账字段生成建表方案（演示）。配置后此按钮将在飞书真实建表并自动保存 table_id。"
    };
  }
  const baseUrl = new URL(FEISHU_BASE_URL);
  if (baseUrl.hostname !== "open.feishu.cn") throw Object.assign(new Error("飞书接口地址校验失败"), { status: 400 });
  const url = `${FEISHU_BASE_URL}/apps/${encodeURIComponent(settings.feishu_app_token)}/tables`;
  const response = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${settings.feishu_access_token}`, "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ table: { name: tableName, default_view_name: "客户台账视图", fields: LEDGER_TABLE_FIELDS } })
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.code !== 0) {
    const message = payload?.msg || payload?.message || response.statusText || "飞书建表失败";
    throw Object.assign(new Error(`飞书 Bitable 建表失败：${message}`), { status: 502 });
  }
  return {
    mode: "feishu_bitable",
    degraded: false,
    tableId: payload?.data?.table_id || "",
    tableName,
    appToken: settings.feishu_app_token
  };
}

export const feishuClient = {
  syncCustomers,
  initializeTable
};

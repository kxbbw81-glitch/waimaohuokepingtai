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

export const feishuClient = {
  syncCustomers
};

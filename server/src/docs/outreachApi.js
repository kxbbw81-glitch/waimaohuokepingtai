const response = { description: "统一响应 { code, message, data }" };
const pathId = [{ name: "id", in: "path", required: true, schema: { type: "string" } }];
const string = { type: "string" };
function operation(summary, properties, required = [], withId = false) {
  return {
    tags: ["开发信生产台"], summary, security: [{ bearerAuth: [] }],
    ...(withId ? { parameters: pathId } : {}),
    ...(properties ? { requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties, required } } } } } : {}),
    responses: { 200: response, 400: { description: "参数不合法" }, 401: { description: "未登录" }, 403: { description: "授权或套餐不允许" }, 404: { description: "资源不存在或不属于当前账号" }, 409: { description: "版本冲突、已锁定或不符合开发条件" }, 503: { description: "AI未连接" } }
  };
}
export const outreachPaths = {
  "/api/outreach/catalog": { get: operation("读取当前账号的客户、产品和任务来源") },
  "/api/outreach/batches": {
    get: operation("批次历史和服务器处理进度"),
    post: operation("创建持久化批次，仅排队生成草稿，不发送", {
      name: { ...string, maxLength: 100 }, customerIds: { type: "array", minItems: 1, maxItems: 500, items: string }, productId: string,
      seller: { ...string, minLength: 10, maxLength: 4000 }, goal: { enum: ["确认产品兴趣", "发送产品目录", "邀请样品评估", "寻找采购负责人"] },
      language: { enum: ["English", "Deutsch", "Español", "Français", "中文"] }, rules: { ...string, maxLength: 2000 }, confirmed: { type: "boolean", enum: [true] }
    }, ["name", "customerIds", "productId", "seller", "goal", "language", "confirmed"])
  },
  "/api/outreach/batches/{id}": { get: operation("读取批次草稿、审核版本、证据摘录和失败原因", null, [], true) },
  "/api/outreach/batches/{id}/rewrite": { post: operation("重试或重写未审核内容，保护已审核及跳过项", { rules: { ...string, maxLength: 2000 } }, ["rules"], true) },
  "/api/outreach/items/{id}": { put: operation("按期望版本保存正文，保存后重新审核", { revision: { type: "integer", minimum: 1 }, subject: { ...string, minLength: 2, maxLength: 220 }, body: { ...string, minLength: 10, maxLength: 6000 } }, ["revision", "subject", "body"], true) },
  "/api/outreach/items/{id}/review": { post: operation("人工审核当前版本或跳过客户；通过时必须提交revision", { action: { enum: ["approve", "skip"] }, revision: { type: "integer", minimum: 1 } }, ["action"], true) },
  "/api/outreach/items/{id}/followups": { post: operation("为已审核首封准备未回复跟进，已回复或退订时拒绝", { day: { type: "integer", enum: [3, 7, 14] } }, ["day"], true) }
};

# Codex 任务书 · V5 套餐体系下一阶段：真实能力接入改造

> 派发方：ZCode（已完成 V5 套餐改造并实测验收）
> 项目根目录：`D:\Codex_Workspace\01_Projects_正式项目\技能配置专用\useailiu-trial-clone`
> 必读文档：`docs/套餐V5改造综合方案.md`（权威定稿）、`docs/preview-plan-v5.html`（UI 定稿）
> 日期：2026-09-05

---

## 0. 现状（重要，不要推翻）

V5 套餐体系**已经实现并通过实测验收**，你在它之上做真实能力接入，不是重做套餐：

- 权限单源：`server/src/services/planService.js`（PLANS 配额 + FEATURES 功能表 + hasFeature 区间判定）
- 门禁：`server/src/middleware/auth.js` 的 `requireCapability(featureKey)`，无权返回 `403 { code: "UPGRADE_REQUIRED", data: {...} }`
- 配额：批量 20/100/500、并发 1/3/10、台账 500/5000/不限、海关 3000/月/不限、邮箱 0/0/5、发信 100/日、轻量背调 90/900/不限（`feature_usage` 表计数）
- 提醒生命周期：任务完成→台账桥接（`taskService.js` 的 `bridgeLeadsToLedger`）→首条跟进+1天→完成后按 3/7/14/30 自动生成下一条（`professionalService.updateFollowup`）
- 前端：三段分组导航三级呈现、驾驶舱工作台、氛围条、升级弹窗（全部按 `client/src` 现有实现）
- 全部改动**未提交 git**，先 `git status` / `git diff` 了解现状再动手

**铁律：不得修改 planService 的档位数值与 FEATURES 归属；不得绕过或弱化 UPGRADE_REQUIRED 门禁；邮件发送必须保留人工确认；一切文案保持「证据优先、人工确认、本地部署数据边界」。**

## 1. 本阶段目标：把 Mock 换成真实能力（保持现有接口契约不变）

按优先级逐项做，每项独立可验收：

### 1.1 真实 AI 调用（服务端统一出口）
- 新建 `server/src/services/aiClient.js`：读 `ai_provider_settings`（provider: codex/openai/deepseek/tongyi/ollama/compatible + baseUrl + model + apiKey），OpenAI 兼容 Chat Completions 调用；codex 本地走保留现状
- 接入点：`professionalService.runLiteResearch / runDeepResearch`（prompt 产出与现有返回结构字段一致：lite 三项 checks、deep 五维 dimensions/qualityScore/grade/riskFlags/recommendations）
- 无 API Key 或调用失败 → 回退现有 mock，响应里加 `degraded: true` 标记，不报错中断

### 1.2 真实 SMTP 发信
- `server/package.json` 加 `nodemailer`；`professionalService.sendDraft` 在现有配额校验后：`status === "connected"` 的邮箱走真实 SMTP，`mock_connected` 保持 mock
- 邮箱测试接口 `testMailbox`：真实 SMTP verify（connected 模式）
- 人工确认流程不变（仍是用户点确认后才调 sendDraft）

### 1.3 专业 Excel 真实生成（增长版专属，权限路由已就位）
- 加 `exceljs`；`exportExcel` 输出真实 .xlsx 文件下载：三个 Sheet（客户台账/跟进计划/开发信记录），带筛选头行与公式模板列（如台账加「跟进状态」公式列）
- 保持 `requireCapability("excel_export")` 不变

### 1.4 海关文件真实解析
- 加 `xlsx` 解析；`importCustoms` 支持 base64 文件内容或服务器本地路径：识别表头（进口商名称/国家/产品/HS编码/日期/数量，中英文表头都要兼容），映射写入 customs_records
- 月配额校验逻辑保持不变（3000/月）

### 1.5 飞书智能表格（转化版）
- `exportFeishu` 改为可配置真实调用：用户在设置里填 飞书 app_token + Personal Access Token（存 `ai_provider_settings` 旁的新表或复用配置表加字段），走飞书开放平台 Bitable API 写入「客户台账」数据表
- 未配置 → 保持现有 mock 响应 + `degraded: true`

## 2. 明确不做（本期范围外）

- 不做多账号/团队成员登录体系（转化版 5 人团队仍是预留）
- 不做支付/自动升档（仍是管理员后台手动分配套餐）
- 不改前端布局与套餐文案（如需小修以配合接口，保持在现有设计语言内）

## 3. 每步验收标准（做完一项验一项）

1. 后端：`cd server && node -e "import('./src/routes.js')"` 无报错
2. 迁移：`npm --prefix server run init:db` 幂等通过
3. 前端：`cd client && npx vite build` 通过
4. 冒烟（curl，guest→explorer / admin→conversion 两视角）：
   - explorer：真实能力全部被 UPGRADE_REQUIRED 拦截不变
   - conversion：AI 背调返回真实/降级标记、SMTP connected 邮箱真实发信（可用本地 smtp 测试服务或标注待真箱验证）、xlsx 可下载且用 Excel 打开有 3 个 Sheet、海关 xlsx 解析入库行数正确
5. 全程 `git add -A && git commit` 每完成一项提交一次，message 前缀 `v5-real:`

## 4. 汇报要求

- 每完成一节，在最终回复中列出：改动文件清单、新增依赖、验收命令输出摘要、遗留风险
- 不确定口径时优先读 `docs/套餐V5改造综合方案.md`，仍不明确则标注 TODO 而不是自行发挥

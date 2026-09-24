import { Router } from "express";
import { outreachController } from "./controllers/outreachController.js";
import { connectionController } from "./controllers/connectionController.js";
import { adminController } from "./controllers/adminController.js";
import { acquisitionSkillController } from "./controllers/acquisitionSkillController.js";
import { authController } from "./controllers/authController.js";
import { guestTrialController } from "./controllers/guestTrialController.js";
import { planController } from "./controllers/planController.js";
import { professionalController } from "./controllers/professionalController.js";
import { taskController } from "./controllers/taskController.js";
import { workbenchController } from "./controllers/workbenchController.js";
import { requireAdmin, requireAuth, requireCapability, requireCustomerAdmin, requireLicense } from "./middleware/auth.js";
import { licenseController } from "./controllers/licenseController.js";
import { auditOperations, cloudOnly, loginLimit } from "./middleware/commercialSecurity.js";
import { ok } from "./utils/respond.js";

export const router = Router();
router.use(auditOperations);
router.get("/auth/bootstrap", licenseController.bootstrap);
router.post("/auth/customer/login", loginLimit, licenseController.login);

// 公开路由：健康检查、三档套餐配置、登录。
router.get("/health", (req, res) => ok(res, { status: "ok" }));
// 免密访客体验；额度只能随已认证的任务创建在服务端占用。
router.post("/guest/init", cloudOnly, guestTrialController.init);
router.get("/plans", planController.list);
// 旧入口沿用同一设备/IP策略，不能创建无指纹的新体验账号。
router.post("/auth/guest", cloudOnly, guestTrialController.init);
router.post("/auth/admin/login", cloudOnly, loginLimit, authController.adminLogin);

router.use(requireAuth);

router.get("/session", taskController.session);
// 授权失效后保留登录、续期与改密入口，其余业务失败关闭。
router.get("/license/status", requireCustomerAdmin, licenseController.status);
router.post("/license/install", requireCustomerAdmin, licenseController.install);
router.get("/license/logs", requireCustomerAdmin, licenseController.logs);
router.post("/auth/customer/password", requireCustomerAdmin, licenseController.password);
router.use(requireLicense);
router.get("/admin/licenses/customers", requireAdmin, licenseController.customers);
router.post("/admin/licenses/customers", requireAdmin, licenseController.createCustomer);
router.post("/admin/licenses/customers/:id/issue", requireAdmin, licenseController.issue);
router.get("/admin/licenses/issuances", requireAdmin, licenseController.issuances);
router.get("/admin/audit-logs", requireAdmin, licenseController.logs);
router.get("/plans/me", planController.me);
router.get("/workbench", workbenchController.summary);

router.post("/tasks", taskController.create);
router.get("/tasks/:id", taskController.detail);
router.post("/tasks/:id/cancel", taskController.cancel);
router.get("/tasks/:id/leads", taskController.leads);

router.get("/acquisition-skills", acquisitionSkillController.list);
router.post("/acquisition-skills", requireAdmin, acquisitionSkillController.create);
router.post("/acquisition-skills/import-zip", requireAdmin, professionalController.importSkillPackage);

// 客户背调：轻量按月配额（服务层 feature_usage 计数）；深度为转化版模块。
router.get("/research/usage", professionalController.researchUsage);
router.post("/research/lite", requireCapability("lite_research"), professionalController.runLiteResearch);
router.post("/research/deep", requireCapability("deep_research"), professionalController.runDeepResearch);

// 导出三级：CSV 全套餐 → 专业 Excel 增长版专属 → 飞书转化版。
router.get("/exports/csv", requireCapability("lead_export_csv"), professionalController.exportCsv);
router.get("/exports/excel", requireCapability("excel_export"), professionalController.exportExcel);
router.post("/exports/feishu/init", requireCapability("feishu_export"), professionalController.initFeishuTable);
router.post("/exports/feishu", requireCapability("feishu_export"), professionalController.exportFeishu);

// 管理员：后台总览 + 套餐分配（本期升档落点）。
router.get("/admin/overview", requireAdmin, adminController.overview);
router.put("/admin/users/:id/plan", requireAdmin, adminController.setPlan);
router.put("/admin/users/:id/access", requireAdmin, adminController.setAccess);
router.post("/admin/users/:id/trial-quota", requireAdmin, adminController.addTrialGroups);
router.get("/admin/finance", requireAdmin, adminController.finance);
router.post("/admin/finance/receipts", requireAdmin, adminController.recordReceipt);
router.post("/admin/finance/receipts/:id/void", requireAdmin, adminController.voidReceipt);
router.post("/admin/add-quota", requireAdmin, guestTrialController.addQuota);
router.post("/admin/block-guest", requireAdmin, guestTrialController.blockGuest);
router.get("/admin/guest-trials", requireAdmin, guestTrialController.listAll);

// 台账 / 跟进 / 产品 / 项目 / AI 设置：登录即可用，容量与配额在服务层校验。
router.get("/professional/overview", professionalController.overview);

// 产品库：模板下载与批量导入（配额在服务层）。
router.get("/products/template", professionalController.productTemplate);
router.post("/products/import", professionalController.importProducts);
// 产品知识库（RAG-lite）：统计与检索。增长版起能力。
router.get("/knowledge/stats", requireCapability("product_knowledge_base"), professionalController.knowledgeStats);
router.get("/knowledge/search", requireCapability("product_knowledge_base"), professionalController.searchKnowledge);
// AI 智能沟通：基于产品知识库生成回复草稿（人工确认后使用）。
router.post("/assistant/reply", professionalController.assistantReply);

router.get("/products", professionalController.listProducts);
router.post("/products", professionalController.createProduct);
router.put("/products/:id", professionalController.updateProduct);
router.delete("/products/:id", professionalController.deleteProduct);

router.get("/projects", professionalController.listProjects);
router.post("/projects", professionalController.createProject);
router.put("/projects/:id", professionalController.updateProject);
router.delete("/projects/:id", professionalController.deleteProject);

router.get("/leads/code/:code", professionalController.lookupLeadByCode);
router.get("/customer-ledger/:id/logs", professionalController.listCustomerLogs);
router.post("/customer-ledger/:id/logs", professionalController.addCustomerLog);
router.delete("/customer-ledger/logs/:logId", professionalController.deleteCustomerLog);
router.get("/customer-ledger", professionalController.listCustomers);
router.post("/customer-ledger", professionalController.createCustomer);
router.put("/customer-ledger/:id", professionalController.updateCustomer);
router.delete("/customer-ledger/:id", professionalController.deleteCustomer);

router.get("/followups", professionalController.listFollowups);
router.post("/followups", professionalController.createFollowup);
router.put("/followups/:id", professionalController.updateFollowup);
router.delete("/followups/:id", professionalController.deleteFollowup);

router.get("/ai-settings", professionalController.getAiSettings);
router.get("/search-settings", requireCapability("task_create"), connectionController.search);
router.put("/search-settings", requireCapability("task_create"), connectionController.saveSearch);
router.get("/ai-settings/codex-status", connectionController.codex);
router.get("/mailboxes/:id/imap", requireCapability("inbox_ai"), connectionController.imap);
router.put("/mailboxes/:id/imap", requireCapability("inbox_ai"), connectionController.saveImap);
router.post("/mailboxes/:id/imap/test", requireCapability("inbox_ai"), connectionController.testImap);
router.post("/mailboxes/:id/sync", requireCapability("inbox_ai"), connectionController.sync);
router.put("/ai-settings", professionalController.saveAiSettings);
router.post("/ai-settings/test", professionalController.testAiSettings);

// 邮箱与发信：转化版模块。
router.get("/mailboxes", requireCapability("multi_mailbox"), professionalController.listMailboxes);
router.post("/mailboxes", requireCapability("multi_mailbox"), professionalController.createMailbox);
router.put("/mailboxes/:id", requireCapability("multi_mailbox"), professionalController.updateMailbox);
router.delete("/mailboxes/:id", requireCapability("multi_mailbox"), professionalController.deleteMailbox);
router.post("/mailboxes/:id/test", requireCapability("multi_mailbox"), professionalController.testMailbox);

// 开发信草稿全套餐可用（AI 开发信）；发送与发送记录为转化版模块。
router.get("/outreach/catalog", requireCapability("ai_outreach"), outreachController.catalog);
router.get("/outreach/batches", requireCapability("ai_outreach"), outreachController.list);
router.post("/outreach/batches", requireCapability("ai_outreach"), outreachController.create);
router.get("/outreach/batches/:id", requireCapability("ai_outreach"), outreachController.detail);
router.post("/outreach/batches/:id/rewrite", requireCapability("ai_outreach"), outreachController.rewrite);
router.put("/outreach/items/:id", requireCapability("ai_outreach"), outreachController.edit);
router.post("/outreach/items/:id/review", requireCapability("ai_outreach"), outreachController.review);
router.post("/outreach/items/:id/followups", requireCapability("ai_outreach"), outreachController.followup);
router.get("/email-drafts", professionalController.listDrafts);
router.post("/email-drafts", professionalController.createDraft);
router.put("/email-drafts/:id", professionalController.updateDraft);
router.delete("/email-drafts/:id", professionalController.deleteDraft);
router.post("/email-drafts/:id/send", requireCapability("email_send"), professionalController.sendDraft);
router.post("/email-drafts/:id/approve", requireCapability("email_send"), professionalController.approveDraft);
router.get("/sent-emails", requireCapability("email_send"), professionalController.listSentEmails);

// AI 收件箱：转化版模块。
router.get("/inbox/messages", requireCapability("inbox_ai"), professionalController.listInbox);
router.post("/inbox/messages", requireCapability("inbox_ai"), professionalController.importInbox);
router.post("/inbox/messages/:id/translate", requireCapability("inbox_ai"), professionalController.translateInbox);
router.post("/inbox/messages/:id/analyze", requireCapability("inbox_ai"), professionalController.analyzeInbox);
router.delete("/inbox/messages/:id", requireCapability("inbox_ai"), professionalController.deleteInbox);

// 海关数据：增长版模块（月配额在服务层）。标准模板下载：固定列直读，无需识别。
router.get("/customs/template", requireCapability("customs_import"), professionalController.customsTemplate);
router.get("/customs/imports", requireCapability("customs_import"), professionalController.listCustomsImports);
router.post("/customs/imports", requireCapability("customs_import"), professionalController.importCustoms);
router.get("/customs/imports/:id/records", requireCapability("customs_import"), professionalController.listCustomsRecords);
router.delete("/customs/imports/:id", requireCapability("customs_import"), professionalController.deleteCustomsImport);

import { Router } from "express";
import { adminController } from "./controllers/adminController.js";
import { authController } from "./controllers/authController.js";
import { professionalController } from "./controllers/professionalController.js";
import { taskController } from "./controllers/taskController.js";
import { requireAdmin, requireAuth } from "./middleware/auth.js";
import { ok } from "./utils/respond.js";

export const router = Router();

/**
 * @openapi
 * /api/health:
 *   get:
 *     summary: 健康检查
 */
router.get("/health", (req, res) => ok(res, { status: "ok" }));

/**
 * @openapi
 * /api/auth/guest:
 *   post:
 *     summary: 创建访客体验账号
 */
router.post("/auth/guest", authController.guest);

/**
 * @openapi
 * /api/auth/admin/login:
 *   post:
 *     summary: 管理员登录
 */
router.post("/auth/admin/login", authController.adminLogin);

router.use(requireAuth);

/**
 * @openapi
 * /api/session:
 *   get:
 *     summary: 获取当前用户、额度、任务与当前结果
 */
router.get("/session", taskController.session);

/**
 * @openapi
 * /api/tasks:
 *   post:
 *     summary: 创建客户开发任务
 */
router.post("/tasks", taskController.create);

router.get("/tasks/:id", taskController.detail);
router.post("/tasks/:id/cancel", taskController.cancel);
router.get("/tasks/:id/leads", taskController.leads);

router.get("/admin/overview", requireAdmin, adminController.overview);

/**
 * @openapi
 * /api/professional/overview:
 *   get:
 *     summary: 获取 699 专业版功能配属总览
 *     tags: [Professional]
 * /api/products:
 *   get:
 *     summary: 产品资料列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建产品资料
 *     tags: [Professional]
 * /api/projects:
 *   get:
 *     summary: 多项目管理列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建开发项目
 *     tags: [Professional]
 * /api/customer-ledger:
 *   get:
 *     summary: 客户台账列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建客户台账记录
 *     tags: [Professional]
 * /api/followups:
 *   get:
 *     summary: 跟进计划列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建跟进计划
 *     tags: [Professional]
 * /api/mailboxes:
 *   get:
 *     summary: 多邮箱配置列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建 SMTP 发件邮箱
 *     tags: [Professional]
 * /api/ai-settings:
 *   get:
 *     summary: 获取本地 AI 服务连接配置
 *     tags: [Professional]
 *   put:
 *     summary: 保存本地 AI 服务连接配置
 *     tags: [Professional]
 * /api/email-drafts:
 *   get:
 *     summary: AI 开发信草稿列表
 *     tags: [Professional]
 *   post:
 *     summary: 创建或生成开发信草稿
 *     tags: [Professional]
 * /api/sent-emails:
 *   get:
 *     summary: 已发送邮件记录
 *     tags: [Professional]
 * /api/inbox/messages:
 *   get:
 *     summary: AI 收件箱消息列表
 *     tags: [Professional]
 *   post:
 *     summary: 导入收件箱消息
 *     tags: [Professional]
 * /api/customs/imports:
 *   get:
 *     summary: 海关数据导入批次
 *     tags: [Professional]
 *   post:
 *     summary: 导入并识别海关数据
 *     tags: [Professional]
 */
router.get("/professional/overview", requireAdmin, professionalController.overview);

router.get("/products", requireAdmin, professionalController.listProducts);
router.post("/products", requireAdmin, professionalController.createProduct);
router.put("/products/:id", requireAdmin, professionalController.updateProduct);
router.delete("/products/:id", requireAdmin, professionalController.deleteProduct);

router.get("/projects", requireAdmin, professionalController.listProjects);
router.post("/projects", requireAdmin, professionalController.createProject);
router.put("/projects/:id", requireAdmin, professionalController.updateProject);
router.delete("/projects/:id", requireAdmin, professionalController.deleteProject);

router.get("/customer-ledger", requireAdmin, professionalController.listCustomers);
router.post("/customer-ledger", requireAdmin, professionalController.createCustomer);
router.put("/customer-ledger/:id", requireAdmin, professionalController.updateCustomer);
router.delete("/customer-ledger/:id", requireAdmin, professionalController.deleteCustomer);

router.get("/followups", requireAdmin, professionalController.listFollowups);
router.post("/followups", requireAdmin, professionalController.createFollowup);
router.put("/followups/:id", requireAdmin, professionalController.updateFollowup);
router.delete("/followups/:id", requireAdmin, professionalController.deleteFollowup);

router.get("/mailboxes", requireAdmin, professionalController.listMailboxes);
router.post("/mailboxes", requireAdmin, professionalController.createMailbox);
router.put("/mailboxes/:id", requireAdmin, professionalController.updateMailbox);
router.delete("/mailboxes/:id", requireAdmin, professionalController.deleteMailbox);
router.post("/mailboxes/:id/test", requireAdmin, professionalController.testMailbox);

router.get("/ai-settings", requireAdmin, professionalController.getAiSettings);
router.put("/ai-settings", requireAdmin, professionalController.saveAiSettings);
router.post("/ai-settings/test", requireAdmin, professionalController.testAiSettings);

router.get("/email-drafts", requireAdmin, professionalController.listDrafts);
router.post("/email-drafts", requireAdmin, professionalController.createDraft);
router.put("/email-drafts/:id", requireAdmin, professionalController.updateDraft);
router.delete("/email-drafts/:id", requireAdmin, professionalController.deleteDraft);
router.post("/email-drafts/:id/send", requireAdmin, professionalController.sendDraft);
router.get("/sent-emails", requireAdmin, professionalController.listSentEmails);

router.get("/inbox/messages", requireAdmin, professionalController.listInbox);
router.post("/inbox/messages", requireAdmin, professionalController.importInbox);
router.post("/inbox/messages/:id/translate", requireAdmin, professionalController.translateInbox);
router.post("/inbox/messages/:id/analyze", requireAdmin, professionalController.analyzeInbox);
router.delete("/inbox/messages/:id", requireAdmin, professionalController.deleteInbox);

router.get("/customs/imports", requireAdmin, professionalController.listCustomsImports);
router.post("/customs/imports", requireAdmin, professionalController.importCustoms);
router.get("/customs/imports/:id/records", requireAdmin, professionalController.listCustomsRecords);
router.delete("/customs/imports/:id", requireAdmin, professionalController.deleteCustomsImport);

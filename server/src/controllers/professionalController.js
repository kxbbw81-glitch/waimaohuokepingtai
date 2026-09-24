import { z } from "zod";
import { professionalService } from "../services/professionalService.js";
import { ok } from "../utils/respond.js";

const productSchema = z.object({
  name: z.string().min(2).max(160),
  productCode: z.string().max(40).optional().or(z.literal("")),
  keywords: z.string().max(500).optional().or(z.literal("")),
  category: z.string().max(120).optional().or(z.literal("")),
  applications: z.string().max(4000).optional().or(z.literal("")),
  advantages: z.string().max(4000).optional().or(z.literal("")),
  price: z.coerce.number().min(0).optional(),
  supplyPrice: z.coerce.number().min(0).optional(),
  moq: z.string().max(120).optional(),
  deliveryDays: z.coerce.number().int().min(1).max(365).optional(),
  certifications: z.string().max(500).optional(),
  imageUrl: z.string().max(600).optional().or(z.literal("")),
  remarks: z.string().max(2000).optional(),
  status: z.enum(["active", "paused", "archived"]).optional()
});

const projectSchema = z.object({
  name: z.string().min(2).max(180),
  productId: z.string().optional().nullable(),
  targetMarket: z.string().min(2).max(180),
  customerType: z.string().min(2).max(180),
  status: z.enum(["active", "paused", "archived"]).optional()
});

const customerSchema = z.object({
  projectId: z.string().optional().nullable(),
  customerCode: z.string().max(40).optional().or(z.literal("")),
  contactName: z.string().max(120).optional(),
  contactPhone: z.string().max(60).optional(),
  notes: z.string().max(4000).optional(),
  company: z.string().max(220).optional().or(z.literal("")),
  country: z.string().max(120).optional().or(z.literal("")),
  website: z.string().url().optional().or(z.literal("")),
  contactEmail: z.string().email().optional().or(z.literal("")),
  grade: z.enum(["A", "B", "C"]).optional(),
  stage: z.enum(["新线索", "已筛选", "待开发", "已联系", "已回复", "已报价", "已成交"]).optional(),
  fitScore: z.coerce.number().int().min(0).max(100).optional(),
  confidenceScore: z.coerce.number().int().min(0).max(100).optional(),
  evidence: z.array(z.string().max(500)).optional(),
  riskFlags: z.array(z.string().max(300)).optional(),
  nextAction: z.string().max(1000).optional()
});

const followupSchema = z.object({
  customerId: z.string(),
  dueDate: z.string().min(4).max(40),
  action: z.string().min(2).max(1000),
  status: z.enum(["pending", "done", "skipped"]).optional(),
  note: z.string().max(1000).optional()
});

const mailboxSchema = z.object({
  label: z.string().min(2).max(120),
  email: z.string().email(),
  smtpHost: z.string().min(2).max(180),
  smtpPort: z.coerce.number().int().min(1).max(65535),
  smtpUser: z.string().max(220).optional().or(z.literal("")),
  smtpPass: z.string().max(1000).optional().or(z.literal("")),
  smtpPassword: z.string().max(1000).optional().or(z.literal("")),
  smtpSecure: z.boolean().optional(),
  senderName: z.string().max(120).optional(),
  isDefault: z.boolean().optional(),
  status: z.enum(["mock_connected", "connected", "disabled"]).optional()
});

const aiSettingsSchema = z.object({
  provider: z.enum(["codex", "openai", "deepseek", "moonshot", "zhipu", "ernie", "spark", "hunyuan", "minimax", "tongyi", "ollama", "compatible"]),
  baseUrl: z.string().url().optional().or(z.literal("")),
  model: z.string().min(2).max(120),
  apiKey: z.string().max(500).optional().or(z.literal("")),
  feishuAppToken: z.string().max(300).optional().or(z.literal("")),
  feishuTableId: z.string().max(300).optional().or(z.literal("")),
  feishuAccessToken: z.string().max(3000).optional().or(z.literal("")),
  temperature: z.coerce.number().min(0).max(2).optional(),
  maxTokens: z.coerce.number().int().min(256).max(128000).optional()
});

const draftSchema = z.object({
  revision: z.number().int().positive().optional(),
  customerId: z.string(),
  type: z.enum(["first_touch", "follow_up", "reply"]).optional(),
  subject: z.string().min(2).max(220).optional(),
  body: z.string().min(2).max(6000).optional(),
  qualityCheck: z.array(z.string().max(500)).optional(),
  status: z.enum(["draft"]).optional()
});

const sendSchema = z.object({
  mailboxId: z.string(), approvalId: z.string().uuid()
});

const skillPackageSchema = z.object({
  fileName: z.string().max(220).optional(),
  fileBase64: z.string().min(10)
});

const logSchema = z.object({
  content: z.string().min(1, "请填写沟通内容").max(4000)
});

const importProductsSchema = z.object({
  fileName: z.string().max(220).optional(),
  fileBase64: z.string().min(10)
});

const assistantSchema = z.object({
  customerMessage: z.string().min(2, "请粘贴客户原话").max(6000),
  goal: z.string().max(200).optional(),
  language: z.string().max(40).optional(),
  tone: z.string().max(80).optional()
});

const inboxSchema = z.object({
  mailboxId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  fromEmail: z.string().email(),
  subject: z.string().min(2).max(220),
  body: z.string().min(2).max(6000),
  receivedAt: z.string().optional(),
  status: z.enum(["unread", "translated", "analyzed", "closed"]).optional()
});

const customsImportSchema = z.object({
  fileName: z.string().min(2).max(220),
  fileType: z.enum(["csv", "tsv", "xlsx", "xls"]).optional(),
  fileBase64: z.string().max(12 * 1024 * 1024).optional(),
  filePath: z.never().optional(),
  recognizedFields: z.record(z.string()).optional(),
  records: z.array(z.object({
    importerName: z.string().min(1).max(220),
    country: z.string().min(1).max(120),
    productName: z.string().min(1).max(220),
    hsCode: z.string().max(40).optional(),
    transactionDate: z.string().max(40).optional(),
    transactionCount: z.coerce.number().int().min(1).optional(),
    matchScore: z.coerce.number().int().min(0).max(100).optional()
  })).optional()
});

export const professionalController = {
  approveDraft(req, res) {
    const input = z.object({ mailboxId: z.string(), revision: z.number().int(), recipientEmail: z.string().email(), evidenceUrl: z.string().url(), confirmed: z.literal(true) }).parse(req.body);
    ok(res, professionalService.approveDraft(req.auth, req.params.id, input));
  },
  overview(req, res) {
    ok(res, professionalService.overview(req.auth));
  },

  listProducts(req, res) { ok(res, { products: professionalService.listProducts(req.auth) }); },
  createProduct(req, res) { ok(res, { product: professionalService.createProduct(req.auth, productSchema.parse(req.body)) }); },
  updateProduct(req, res) { ok(res, { product: professionalService.updateProduct(req.auth, req.params.id, productSchema.partial().parse(req.body)) }); },
  deleteProduct(req, res) { ok(res, professionalService.deleteProduct(req.auth, req.params.id)); },

  listProjects(req, res) { ok(res, { projects: professionalService.listProjects(req.auth) }); },
  createProject(req, res) { ok(res, { project: professionalService.createProject(req.auth, projectSchema.parse(req.body)) }); },
  updateProject(req, res) { ok(res, { project: professionalService.updateProject(req.auth, req.params.id, projectSchema.partial().parse(req.body)) }); },
  deleteProject(req, res) { ok(res, professionalService.deleteProject(req.auth, req.params.id)); },

  listCustomers(req, res) { ok(res, { customers: professionalService.listCustomers(req.auth) }); },
  createCustomer(req, res) { ok(res, { customer: professionalService.createCustomer(req.auth, customerSchema.parse(req.body)) }); },
  updateCustomer(req, res) { ok(res, { customer: professionalService.updateCustomer(req.auth, req.params.id, customerSchema.partial().parse(req.body)) }); },
  deleteCustomer(req, res) { ok(res, professionalService.deleteCustomer(req.auth, req.params.id)); },

  listFollowups(req, res) { ok(res, { followups: professionalService.listFollowups(req.auth) }); },
  createFollowup(req, res) { ok(res, { followup: professionalService.createFollowup(req.auth, followupSchema.parse(req.body)) }); },
  updateFollowup(req, res) { ok(res, { followup: professionalService.updateFollowup(req.auth, req.params.id, followupSchema.partial().parse(req.body)) }); },
  deleteFollowup(req, res) { ok(res, professionalService.deleteFollowup(req.auth, req.params.id)); },

  listMailboxes(req, res) { ok(res, { mailboxes: professionalService.listMailboxes(req.auth) }); },
  createMailbox(req, res) { ok(res, { mailbox: professionalService.createMailbox(req.auth, mailboxSchema.parse(req.body)) }); },
  updateMailbox(req, res) { ok(res, { mailbox: professionalService.updateMailbox(req.auth, req.params.id, mailboxSchema.partial().parse(req.body)) }); },
  deleteMailbox(req, res) { ok(res, professionalService.deleteMailbox(req.auth, req.params.id)); },
  testMailbox(req, res, next) {
    professionalService.testMailbox(req.auth, req.params.id).then((mailbox) => ok(res, { mailbox })).catch(next);
  },

  getAiSettings(req, res) { ok(res, { aiSettings: professionalService.getAiSettings(req.auth) }); },
  saveAiSettings(req, res) { ok(res, { aiSettings: professionalService.saveAiSettings(req.auth, aiSettingsSchema.parse(req.body)) }); },
  testAiSettings(req, res, next) {
    professionalService.testAiSettings(req.auth).then((aiSettings) => ok(res, { aiSettings })).catch(next);
  },

  listDrafts(req, res) { ok(res, { drafts: professionalService.listDrafts(req.auth) }); },
  createDraft(req, res) { ok(res, { draft: professionalService.createDraft(req.auth, draftSchema.parse(req.body)) }); },
  updateDraft(req, res) { ok(res, { draft: professionalService.updateDraft(req.auth, req.params.id, draftSchema.partial().parse(req.body)) }); },
  deleteDraft(req, res) { ok(res, professionalService.deleteDraft(req.auth, req.params.id)); },
  sendDraft(req, res, next) {
    try {
      professionalService.sendDraft(req.auth, req.params.id, sendSchema.parse(req.body)).then((sentEmail) => ok(res, { sentEmail })).catch(next);
    } catch (error) {
      next(error);
    }
  },
  listSentEmails(req, res) { ok(res, { sentEmails: professionalService.listSentEmails(req.auth) }); },

  listInbox(req, res) { ok(res, { messages: professionalService.listInbox(req.auth) }); },
  importInbox(req, res) { ok(res, { message: professionalService.importInbox(req.auth, inboxSchema.parse(req.body)) }); },
  translateInbox(req, res, next) { professionalService.translateInbox(req.auth, req.params.id).then((message) => ok(res, { message })).catch(next); },
  analyzeInbox(req, res, next) { professionalService.analyzeInbox(req.auth, req.params.id).then((message) => ok(res, { message })).catch(next); },
  deleteInbox(req, res) { ok(res, professionalService.deleteInbox(req.auth, req.params.id)); },

  listCustomsImports(req, res) { ok(res, { imports: professionalService.listCustomsImports(req.auth) }); },
  importCustoms(req, res) { ok(res, professionalService.importCustoms(req.auth, customsImportSchema.parse(req.body))); },
  listCustomsRecords(req, res) { ok(res, { records: professionalService.listCustomsRecords(req.auth, req.params.id) }); },
  deleteCustomsImport(req, res) { ok(res, professionalService.deleteCustomsImport(req.auth, req.params.id)); },

  lookupLeadByCode(req, res) {
    ok(res, professionalService.lookupLeadByCode(req.auth, req.params.code));
  },
  listCustomerLogs(req, res) {
    ok(res, { logs: professionalService.listCustomerLogs(req.auth, req.params.id) });
  },
  addCustomerLog(req, res) {
    ok(res, { log: professionalService.addCustomerLog(req.auth, req.params.id, logSchema.parse(req.body)) });
  },
  deleteCustomerLog(req, res) {
    ok(res, professionalService.deleteCustomerLog(req.auth, req.params.logId));
  },

  productTemplate(req, res, next) {
    professionalService.productTemplate().then((file) => {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", 'attachment; filename="products-template.xlsx"');
      res.send(file.buffer);
    }).catch(next);
  },
  importProducts(req, res, next) {
    Promise.resolve(professionalService.importProducts(req.auth, importProductsSchema.parse(req.body))).then((result) => ok(res, result)).catch(next);
  },
  knowledgeStats(req, res) {
    ok(res, professionalService.knowledgeStats(req.auth));
  },
  searchKnowledge(req, res) {
    ok(res, professionalService.searchKnowledge(req.auth, req.query.q || ""));
  },
  assistantReply(req, res, next) {
    professionalService.assistantReply(req.auth, assistantSchema.parse(req.body)).then((result) => ok(res, result)).catch(next);
  },

  importSkillPackage(req, res, next) {
    Promise.resolve(professionalService.importSkillPackage(skillPackageSchema.parse(req.body))).then((result) => ok(res, result)).catch(next);
  },
  researchUsage(req, res) { ok(res, professionalService.researchUsage(req.auth)); },
  runLiteResearch(req, res, next) {
    professionalService.runLiteResearch(req.auth, req.body || {}).then((report) => ok(res, { report })).catch(next);
  },
  runDeepResearch(req, res, next) {
    professionalService.runDeepResearch(req.auth, req.body || {}).then((report) => ok(res, { report })).catch(next);
  },

  exportCsv(req, res) {
    const file = professionalService.exportCsv(req.auth);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
    res.send(file.csv);
  },
  customsTemplate(req, res, next) {
    professionalService.customsTemplate().then((file) => {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(file.fileName)}"`);
      res.send(file.buffer);
    }).catch(next);
  },
  exportExcel(req, res, next) {
    professionalService.exportExcel(req.auth).then((file) => {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
      res.send(file.buffer);
    }).catch(next);
  },
  initFeishuTable(req, res, next) {
    professionalService.initializeFeishuTable(req.auth).then((result) => ok(res, result)).catch(next);
  },
  exportFeishu(req, res, next) {
    professionalService.exportFeishu(req.auth).then((result) => ok(res, result)).catch(next);
  }
};

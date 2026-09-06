import { professionalRepository } from "../repositories/professionalRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { randomInt } from "node:crypto";
import { leadRepository } from "../repositories/leadRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { hasFeature, requiredPlanFor, planQuotas, planView, FEATURES } from "./planService.js";
import { aiClient } from "./aiClient.js";
import { smtpClient } from "./smtpClient.js";
import { buildProfessionalWorkbook } from "./excelExporter.js";
import { parseCustomsFile } from "./customsParser.js";
import { feishuClient } from "./feishuClient.js";
import { id } from "../utils/ids.js";

const stages = ["新线索", "已筛选", "待开发", "已联系", "已回复", "已报价", "已成交"];
const FOLLOWUP_CADENCE_DAYS = [3, 7, 14, 30];

function now() {
  return new Date().toISOString();
}

// 本地日期（YYYY-MM-DD）：提醒与配额按用户本机时区计算，不用 UTC。
function localDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function monthStart() {
  const date = new Date();
  return localDate(new Date(date.getFullYear(), date.getMonth(), 1));
}

function plusLocalDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

function upgradeError(featureKey) {
  const required = requiredPlanFor(featureKey);
  return Object.assign(new Error(`${required.name}功能：${FEATURES[featureKey]?.label || featureKey}，请升级套餐后使用`), {
    status: 403,
    code: "UPGRADE_REQUIRED",
    data: { feature: featureKey, requiredPlan: required.key, requiredPlanName: required.name, requiredPlanPrice: required.price }
  });
}

function quotaError(featureKey, message) {
  const required = requiredPlanFor(featureKey);
  return Object.assign(new Error(message), {
    status: 403,
    code: "UPGRADE_REQUIRED",
    data: { feature: featureKey, requiredPlan: required.key, requiredPlanName: required.name, requiredPlanPrice: required.price }
  });
}

function assertFound(row, message = "数据不存在") {
  if (!row) throw Object.assign(new Error(message), { status: 404 });
  return row;
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value || "");
  } catch {
    return fallback;
  }
}

function mapProduct(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    keywords: row.keywords,
    category: row.category,
    applications: row.applications,
    advantages: row.advantages,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapProject(row) {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    productId: row.product_id,
    targetMarket: row.target_market,
    customerType: row.customer_type,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapCustomer(row) {
  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    company: row.company,
    customerCode: row.customer_code || "",
    contactName: row.contact_name || "",
    contactPhone: row.contact_phone || "",
    notes: row.notes || "",
    country: row.country,
    website: row.website,
    contactEmail: row.contact_email,
    grade: row.grade,
    stage: row.stage,
    fitScore: row.fit_score,
    confidenceScore: row.confidence_score,
    evidence: parseJson(row.evidence_json, []),
    riskFlags: parseJson(row.risk_flags_json, []),
    nextAction: row.next_action,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapFollowup(row) {
  return {
    id: row.id,
    userId: row.user_id,
    customerId: row.customer_id,
    company: row.company,
    stage: row.stage,
    dueDate: row.due_date,
    action: row.action,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapMailbox(row) {
  return {
    id: row.id,
    userId: row.user_id,
    label: row.label,
    email: row.email,
    smtpHost: row.smtp_host,
    smtpPort: row.smtp_port,
    smtpUser: row.smtp_user || "",
    smtpSecure: Boolean(row.smtp_secure),
    smtpPasswordStatus: row.smtp_pass ? "configured_local" : "not_configured",
    senderName: row.sender_name,
    isDefault: Boolean(row.is_default),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapAiSettings(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider,
    baseUrl: row.base_url,
    model: row.model,
    apiKeyStatus: row.api_key_status,
    feishuAppToken: row.feishu_app_token || "",
    feishuTableId: row.feishu_table_id || "",
    feishuTokenStatus: row.feishu_token_status || "not_configured",
    feishuLastSyncAt: row.feishu_last_sync_at,
    temperature: row.temperature,
    maxTokens: row.max_tokens,
    status: row.status,
    lastTestAt: row.last_test_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapDraft(row) {
  return {
    id: row.id,
    userId: row.user_id,
    customerId: row.customer_id,
    company: row.company,
    contactEmail: row.contact_email,
    type: row.type,
    subject: row.subject,
    body: row.body,
    qualityCheck: parseJson(row.quality_check_json, []),
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapInbox(row) {
  return {
    id: row.id,
    userId: row.user_id,
    mailboxId: row.mailbox_id,
    customerId: row.customer_id,
    fromEmail: row.from_email,
    subject: row.subject,
    body: row.body,
    receivedAt: row.received_at,
    status: row.status,
    translation: row.translation,
    analysis: parseJson(row.analysis_json, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapCustomsImport(row) {
  return {
    id: row.id,
    userId: row.user_id,
    fileName: row.file_name,
    fileType: row.file_type,
    rowCount: row.row_count,
    recognizedFields: parseJson(row.recognized_fields_json, {}),
    status: row.status,
    createdAt: row.created_at
  };
}

function mapCustomsRecord(row) {
  return {
    id: row.id,
    importId: row.import_id,
    importerName: row.importer_name,
    country: row.country,
    productName: row.product_name,
    hsCode: row.hs_code,
    transactionDate: row.transaction_date,
    transactionCount: row.transaction_count,
    matchScore: row.match_score,
    createdAt: row.created_at
  };
}

function plusDays(days) {
  return plusLocalDays(days);
}

function fillProduct(input = {}) {
  return {
    name: input.name || "Industrial Export Product",
    keywords: input.keywords || "industrial product, importer, distributor, wholesale buyer",
    category: input.category || "B2B export product",
    applications: input.applications || "Importers, distributors, wholesalers, channel partners",
    advantages: input.advantages || "Stable supply, sample support, documentation response, flexible packaging",
    status: input.status || "active"
  };
}

function fillProject(input = {}, fallbackProductId = null) {
  return {
    name: input.name || "Europe Buyer Development",
    productId: input.productId || fallbackProductId,
    targetMarket: input.targetMarket || "Germany / Netherlands",
    customerType: input.customerType || "进口商 / 分销商 / 批发商",
    status: input.status || "active"
  };
}

function fillCustomer(input = {}, fallbackProjectId = null) {
  const fitScore = Number(input.fitScore ?? 88);
  return {
    projectId: input.projectId || fallbackProjectId,
    company: input.company || "Euro Industrial Supply GmbH",
    country: input.country || "Germany",
    website: input.website || "https://example.com/euro-additive-supply",
    contactEmail: input.contactEmail || "procurement@example.com",
    grade: input.grade || (fitScore >= 85 ? "A" : fitScore >= 75 ? "B" : "C"),
    stage: input.stage || "待开发",
    fitScore,
    confidenceScore: Number(input.confidenceScore ?? 84),
    evidence: input.evidence || ["公开页面包含目标产品或相关采购/分销业务信息。", "客户类型匹配进口商或分销商。"],
    riskFlags: input.riskFlags || ["正式联系前需人工复核邮箱来源"],
    nextAction: input.nextAction || "生成首封开发信并人工确认收件邮箱。"
  };
}

function fillFollowup(input = {}, fallbackCustomerId) {
  return {
    customerId: input.customerId || fallbackCustomerId,
    dueDate: input.dueDate || plusDays(3),
    action: input.action || "发送首封开发信后第 3 天跟进，确认是否需要产品资料、报价或样品政策。",
    status: input.status || "pending",
    note: input.note || ""
  };
}

function fillMailbox(input = {}) {
  return {
    label: input.label || "Sales Mailbox",
    email: input.email || "sales@example.com",
    smtpHost: input.smtpHost || "smtp.example.com",
    smtpPort: Number(input.smtpPort || 587),
    smtpUser: input.smtpUser || input.smtp_user || "",
    smtpPass: input.smtpPass || input.smtpPassword || input.smtp_pass || "",
    smtpSecure: Boolean(input.smtpSecure ?? input.smtp_secure ?? false),
    senderName: input.senderName || "Sales Team",
    isDefault: Boolean(input.isDefault ?? true),
    status: input.status || "mock_connected"
  };
}

function fillAiSettings(input = {}) {
  return {
    provider: input.provider || "codex",
    baseUrl: input.baseUrl || "",
    model: input.model || "codex-local",
    apiKey: input.apiKey || "",
    apiKeyStatus: input.apiKey ? "configured_local" : (input.apiKeyStatus || "not_configured"),
    feishuAppToken: input.feishuAppToken || "",
    feishuTableId: input.feishuTableId || "",
    feishuAccessToken: input.feishuAccessToken || "",
    feishuTokenStatus: input.feishuAccessToken ? "configured_local" : (input.feishuTokenStatus || "not_configured"),
    feishuLastSyncAt: input.feishuLastSyncAt || null,
    temperature: Number(input.temperature ?? 0.3),
    maxTokens: Number(input.maxTokens || 4000),
    status: input.status || "mock_connected",
    lastTestAt: input.lastTestAt || null
  };
}

function fillDraft(input = {}, customer) {
  return {
    customerId: input.customerId || customer.id,
    type: input.type || "first_touch",
    subject: input.subject || `Supply option for ${customer.country}`,
    body: input.body || `Hi ${customer.company} team,\n\nI found your public business information while researching potential buyers in ${customer.country}. We support B2B customers with verified product information, sample handling, documentation response, and stable delivery for export projects.\n\nWould it be useful if I send a short catalog and quotation reference for your review?\n\nBest regards,\nSales Team`,
    qualityCheck: input.qualityCheck || ["未编造认证、产能或客户案例。", "发送前需人工确认公开商务邮箱。"],
    status: input.status || "draft"
  };
}

function fillInbox(input = {}, fallbackMailboxId, fallbackCustomerId) {
  return {
    mailboxId: input.mailboxId || fallbackMailboxId,
    customerId: input.customerId || fallbackCustomerId,
    fromEmail: input.fromEmail || "buyer@example.com",
    subject: input.subject || "Re: Product information and quotation",
    body: input.body || "Please send your catalog, MOQ details, and sample policy for review.",
    receivedAt: input.receivedAt || now(),
    status: input.status || "unread",
    translation: input.translation || "",
    analysis: input.analysis || {}
  };
}

function defaultCustomsRecords(importId) {
  const createdAt = now();
  return [
    {
      id: id("cusrec"),
      importId,
      importerName: "Euro Trading Import BV",
      country: "Netherlands",
      productName: "Industrial parts",
      hsCode: "391690",
      transactionDate: "2026-08-12",
      transactionCount: 7,
      matchScore: 91,
      createdAt
    },
    {
      id: id("cusrec"),
      importId,
      importerName: "Global Distribution Hub LLC",
      country: "United States",
      productName: "Packaging components",
      hsCode: "391690",
      transactionDate: "2026-08-03",
      transactionCount: 5,
      matchScore: 86,
      createdAt
    }
  ];
}

function buildMockLiteResearch(input = {}) {
  const company = input.company || "Unknown Company";
  const seed = hashString(company);
  return {
    type: "lite",
    company,
    inputEmail: input.email || "",
    checks: [
      { item: "邮箱域名 / MX 记录", result: seed % 7 === 0 ? "未检测到 MX 记录，建议人工复核" : "MX 记录有效，可正常收信", source: "DNS 查询" },
      { item: "注册信息速查", result: `企业存续 ${3 + (seed % 15)} 年，状态正常`, source: "公开工商目录" },
      { item: "社媒活跃度", result: ["近 30 天有动态", "活跃度中等", "长期未更新"][seed % 3], source: "公开社媒页面" }
    ],
    conclusion: seed % 7 === 0 ? "邮箱存在风险，联系前建议更换公开渠道邮箱。" : "基础信号正常，可进入常规触达节奏。",
    ranAt: now()
  };
}

function buildMockDeepResearch(input = {}) {
  const company = input.company || "Unknown Company";
  const seed = hashString(company);
  const dims = [
    { key: "trade", label: "贸易活跃度", weight: 25, score: 18 + (seed % 8) },
    { key: "reality", label: "公司真实性", weight: 20, score: 15 + (seed % 6) },
    { key: "match", label: "需求匹配度", weight: 20, score: 12 + (seed % 8) },
    { key: "risk", label: "信用风险", weight: 20, score: (seed % 11 === 0) ? 6 : 16 + (seed % 5) },
    { key: "reach", label: "可触达性", weight: 15, score: 9 + (seed % 7) }
  ];
  const risk = dims[3].score < 10;
  const qualityScore = Math.min(100, dims.reduce((sum, d) => sum + Math.round((d.score / d.weight) * d.weight), 0));
  const grade = risk ? "C" : qualityScore >= 80 ? "A" : qualityScore >= 60 ? "B" : "C";
  return {
    type: "deep",
    company,
    qualityScore,
    grade,
    riskFlags: risk ? ["命中制裁/黑名单信号 → 已拦截，不进开发流程"] : [],
    dimensions: dims.map((d) => ({ label: d.label, weight: d.weight, score: Math.min(d.score, d.weight), evidence: [
      `${d.label}：基于公开来源交叉核验（${["海关记录", "官网", "领英", "制裁名单库", "工商目录"][dims.indexOf(d) % 5]}）`
    ] })),
    importRecords: { last12Months: 4 + (seed % 14), avgOrderValue: `US$ ${(8 + (seed % 30))}k` },
    decisionMaker: { title: ["采购经理", "创始人 / 总经理", "供应链总监"][seed % 3], channel: "领英公开主页" },
    recommendations: risk
      ? ["命中风险信号：暂缓投入，保留观察。"]
      : [`${grade} 级重点跟进`, "生成超级个性化开发信（结合背调事实）", `报价策略：按采购规模留 ${grade === "A" ? "8–12" : "5–8"}% 谈判空间`],
    sources: ["海关公开记录", "企业官网", "领英公开页面", "制裁与黑名单公开库"],
    ranAt: now()
  };
}

export const professionalService = {
  ensureProfessionalWorkspace(userId) {
    const existing = professionalRepository.counts(userId);
    if (existing.products > 0) return;
    const user = userRepository.findById(userId);
    const can = (feature) => hasFeature({ role: user?.role || "guest", plan: user?.plan || "explorer" }, feature);
    const product = this.createProduct({ id: userId }, fillProduct());
    const project = this.createProject({ id: userId }, fillProject({}, product.id));
    const customer = this.createCustomer({ id: userId }, fillCustomer({}, project.id));
    this.createFollowup({ id: userId }, fillFollowup({ dueDate: plusDays(0), action: "复核客户证据与公开邮箱，人工确认后发送首封开发信。" }, customer.id));
    this.saveAiSettings({ id: userId }, fillAiSettings({ provider: "codex", model: "codex-local", status: "mock_connected" }));
    this.createDraft({ id: userId }, fillDraft({}, customer));
    // 邮箱 / 收件箱 / 海关种子数据只在对应套餐能力内播种，避免触发配额错误。
    if (can("email_send")) {
      const mailbox = this.createMailbox({ id: userId }, fillMailbox());
      if (can("inbox_ai")) this.importInbox({ id: userId }, fillInbox({}, mailbox.id, customer.id));
    }
    if (can("customs_import")) this.importCustoms({ id: userId }, { fileName: "sample-customs-data.csv", fileType: "csv" });
  },

  overview(auth) {
    const user = userRepository.findById(auth.id);
    const plan = planView(user);
    return {
      plan: `${plan.name} ¥${plan.price}`,
      planKey: plan.key,
      supportDesc: plan.supportDesc,
      quotas: plan.quotas,
      features: plan.features,
      counts: professionalRepository.counts(auth.id),
      aiSettings: this.getAiSettings(auth),
      mailboxes: this.listMailboxes(auth)
    };
  },

  getAiSettings(auth) {
    const existing = professionalRepository.getAiSettings(auth.id);
    if (existing) return mapAiSettings(existing);
    const createdAt = now();
    return mapAiSettings(professionalRepository.upsertAiSettings({ id: id("ai"), userId: auth.id, ...fillAiSettings(), createdAt, updatedAt: createdAt }));
  },
  saveAiSettings(auth, input) {
    const existing = this.getAiSettings(auth);
    const createdAt = existing.createdAt || now();
    const updatedAt = now();
    const merged = fillAiSettings({
      ...existing,
      ...input,
      apiKey: input.apiKey || "",
      apiKeyStatus: input.apiKey ? "configured_local" : existing.apiKeyStatus,
      feishuAccessToken: input.feishuAccessToken || "",
      feishuTokenStatus: input.feishuAccessToken ? "configured_local" : existing.feishuTokenStatus,
      feishuLastSyncAt: existing.feishuLastSyncAt
    });
    return mapAiSettings(professionalRepository.upsertAiSettings({ id: existing.id || id("ai"), userId: auth.id, ...merged, createdAt, updatedAt }));
  },
  async testAiSettings(auth) {
    const settings = this.getAiSettings(auth);
    const updatedAt = now();
    const result = await aiClient.test(auth.id);
    const status = result.ok ? result.status : "degraded_mock";
    return mapAiSettings(professionalRepository.upsertAiSettings({ ...settings, userId: auth.id, status, lastTestAt: updatedAt, createdAt: settings.createdAt, updatedAt }));
  },

  listProducts(auth) {
    return professionalRepository.listProducts(auth.id).map(mapProduct);
  },
  createProduct(auth, input) {
    const createdAt = now();
    return mapProduct(professionalRepository.createProduct({ id: input.id || id("prd"), userId: auth.id, ...fillProduct(input), createdAt, updatedAt: createdAt }));
  },
  updateProduct(auth, productId, input) {
    const existing = mapProduct(assertFound(professionalRepository.findProduct(productId, auth.id)));
    return mapProduct(professionalRepository.updateProduct(productId, auth.id, { ...existing, ...fillProduct({ ...existing, ...input }), updatedAt: now() }));
  },
  deleteProduct(auth, productId) {
    professionalRepository.deleteProduct(productId, auth.id);
    return { deleted: true };
  },

  listProjects(auth) {
    return professionalRepository.listProjects(auth.id).map(mapProject);
  },
  createProject(auth, input) {
    const createdAt = now();
    return mapProject(professionalRepository.createProject({ id: input.id || id("proj"), userId: auth.id, ...fillProject(input), createdAt, updatedAt: createdAt }));
  },
  updateProject(auth, projectId, input) {
    const existing = mapProject(assertFound(professionalRepository.findProject(projectId, auth.id)));
    return mapProject(professionalRepository.updateProject(projectId, auth.id, { ...existing, ...fillProject({ ...existing, ...input }), updatedAt: now() }));
  },
  deleteProject(auth, projectId) {
    professionalRepository.deleteProject(projectId, auth.id);
    return { deleted: true };
  },

  listCustomers(auth) {
    return professionalRepository.listCustomers(auth.id).map(mapCustomer);
  },
  createCustomer(auth, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    let customerCode = String(input.customerCode || "").trim().toUpperCase();
    if (customerCode && !professionalRepository.codeExists(customerCode)) customerCode = "";
    let leadSource = null;
    if (customerCode) leadSource = leadRepository.findByCode(customerCode);
    const companyName = String(input.company || "").trim() || (leadSource ? leadSource.company : "");
    if (!companyName) {
      throw Object.assign(new Error("请填写公司名称，或输入线索客户编码（CUS-XXXXXX）自动带入"), { status: 400 });
    }
    if (!customerCode) {
      customerCode = "CUS-" + randomBytesCode();
      while (professionalRepository.codeExists(customerCode)) customerCode = "CUS-" + randomBytesCode();
    }
    // 编码带入：未填字段由线索记录自动补齐（公司/国家/官网/邮箱/评分）
    const effective = {
      ...input,
      company: companyName,
      country: input.country || (leadSource ? leadSource.country : ""),
      website: input.website || (leadSource ? leadSource.website : ""),
      contactEmail: input.contactEmail || "",
      grade: input.grade || (leadSource ? (leadSource.fit_score >= 85 ? "A" : leadSource.fit_score >= 75 ? "B" : "C") : ""),
      fitScore: input.fitScore ?? (leadSource ? leadSource.fit_score : undefined),
      confidenceScore: input.confidenceScore ?? (leadSource ? leadSource.confidence_score : undefined)
    };
    if (companyName) {
      const duplicate = professionalRepository
        .listCustomers(auth.id)
        .find((row) => String(row.company || "").trim().toLowerCase() === companyName.toLowerCase());
      if (duplicate) {
        throw Object.assign(new Error(`「${companyName}」已在客户台账中（${duplicate.stage}），如需更新请直接编辑该客户`), { status: 409 });
      }
    }
    if (quotas.customerLedgerLimit !== null) {
      const count = professionalRepository.counts(auth.id).customers;
      if (count >= quotas.customerLedgerLimit) {
        throw quotaError("customer_ledger", `当前套餐客户台账上限 ${quotas.customerLedgerLimit} 条，已满。升级套餐可获得更大台账容量。`);
      }
    }
    const createdAt = now();
    return mapCustomer(professionalRepository.createCustomer({
      id: input.id || id("acct"),
      userId: auth.id,
      customerCode,
      contactName: String(input.contactName || "").trim(),
      contactPhone: String(input.contactPhone || "").trim(),
      notes: String(input.notes || "").trim(),
      ...fillCustomer(effective, null),
      createdAt,
      updatedAt: createdAt
    }));
  },

  lookupLeadByCode(auth, code) {
    const normalized = String(code || "").trim().toUpperCase();
    if (!normalized) throw Object.assign(new Error("请输入客户编码"), { status: 400 });
    const inLedger = professionalRepository.findCustomerByCode(normalized);
    if (inLedger) {
      return { found: false, alreadyInLedger: true, customer: mapCustomer(inLedger) };
    }
    const lead = leadRepository.findByCode(normalized);
    if (!lead) throw Object.assign(new Error("未找到该编码对应的线索客户"), { status: 404 });
    return {
      found: true,
      alreadyInLedger: false,
      lead: {
        customerCode: lead.customer_code,
        company: lead.company,
        country: lead.country,
        city: lead.city,
        website: lead.website,
        products: lead.products,
        grade: lead.fit_score >= 85 ? "A" : lead.fit_score >= 75 ? "B" : "C",
        fitScore: lead.fit_score,
        confidenceScore: lead.confidence_score
      }
    };
  },

  listCustomerLogs(auth, customerId) {
    assertFound(professionalRepository.findCustomer(customerId, auth.id), "客户不存在");
    return professionalRepository.listCustomerLogs(auth.id, customerId).map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      content: row.content,
      createdAt: row.created_at
    }));
  },
  addCustomerLog(auth, customerId, input) {
    assertFound(professionalRepository.findCustomer(customerId, auth.id), "客户不存在");
    const content = String(input.content || "").trim();
    if (!content) throw Object.assign(new Error("请填写沟通内容"), { status: 400 });
    const createdAt = now();
    return professionalRepository.createCustomerLog({ id: id("clog"), userId: auth.id, customerId, content, createdAt });
  },
  deleteCustomerLog(auth, logId) {
    professionalRepository.deleteCustomerLog(logId, auth.id);
    return { deleted: true };
  },
  updateCustomer(auth, customerId, input) {
    const existing = mapCustomer(assertFound(professionalRepository.findCustomer(customerId, auth.id)));
    return mapCustomer(professionalRepository.updateCustomer(customerId, auth.id, { ...existing, ...fillCustomer({ ...existing, ...input }), updatedAt: now() }));
  },
  deleteCustomer(auth, customerId) {
    professionalRepository.deleteCustomer(customerId, auth.id);
    return { deleted: true };
  },

  listFollowups(auth) {
    return professionalRepository.listFollowups(auth.id).map(mapFollowup);
  },
  createFollowup(auth, input) {
    assertFound(professionalRepository.findCustomer(input.customerId, auth.id), "客户不存在");
    const createdAt = now();
    return mapFollowup(professionalRepository.createFollowup({ id: input.id || id("fol"), userId: auth.id, ...fillFollowup(input), createdAt, updatedAt: createdAt }));
  },
  updateFollowup(auth, followupId, input) {
    const existing = assertFound(professionalRepository.findFollowup(followupId, auth.id));
    const merged = fillFollowup({ ...existing, ...input }, existing.customer_id);
    assertFound(professionalRepository.findCustomer(merged.customerId, auth.id), "客户不存在");
    const updated = mapFollowup(professionalRepository.updateFollowup(followupId, auth.id, { ...merged, updatedAt: now() }));
    // 跟进生命周期：完成后按 3/7/14/30 节奏自动生成下一条（增长版起能力，探客版保持基础记录）。
    if (input.status === "done" && existing.status !== "done" && hasFeature(userRepository.findById(auth.id) || {}, "followup_reminders")) {
      this.createNextFollowup(auth, merged.customerId);
    }
    return updated;
  },

  createNextFollowup(auth, customerId, dueDate = null) {
    const all = professionalRepository.listFollowups(auth.id).filter((row) => row.customer_id === customerId);
    const doneCount = all.filter((row) => row.status === "done").length;
    if (all.some((row) => row.status === "pending")) return null;
    const step = FOLLOWUP_CADENCE_DAYS[Math.min(doneCount, FOLLOWUP_CADENCE_DAYS.length - 1)];
    if (doneCount >= FOLLOWUP_CADENCE_DAYS.length) return null;
    const customer = professionalRepository.findCustomer(customerId, auth.id);
    const createdAt = now();
    return mapFollowup(professionalRepository.createFollowup({
      id: id("fol"),
      userId: auth.id,
      customerId,
      dueDate: dueDate || plusDays(step),
      action: `第 ${doneCount + 1} 轮跟进（第 ${step} 天节奏）：确认客户进展，推进报价 / 样品 / 成单下一步。`,
      status: "pending",
      note: `自动生成 · ${customer?.company || "客户"} · ${FOLLOWUP_CADENCE_DAYS.join("/")} 天节奏`,
      createdAt,
      updatedAt: createdAt
    }));
  },
  deleteFollowup(auth, followupId) {
    professionalRepository.deleteFollowup(followupId, auth.id);
    return { deleted: true };
  },

  listMailboxes(auth) {
    return professionalRepository.listMailboxes(auth.id).map(mapMailbox);
  },
  createMailbox(auth, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    if (quotas.mailboxLimit === 0) throw upgradeError("multi_mailbox");
    if (quotas.mailboxLimit !== null) {
      const count = professionalRepository.counts(auth.id).mailboxes;
      if (count >= quotas.mailboxLimit) {
        throw quotaError("multi_mailbox", `当前套餐最多配置 ${quotas.mailboxLimit} 个发件邮箱。`);
      }
    }
    const createdAt = now();
    return mapMailbox(professionalRepository.createMailbox({ id: input.id || id("mailbox"), userId: auth.id, ...fillMailbox(input), createdAt, updatedAt: createdAt }));
  },
  updateMailbox(auth, mailboxId, input) {
    const existing = mapMailbox(assertFound(professionalRepository.findMailbox(mailboxId, auth.id)));
    return mapMailbox(professionalRepository.updateMailbox(mailboxId, auth.id, { ...existing, ...fillMailbox({ ...existing, ...input }), updatedAt: now() }));
  },
  deleteMailbox(auth, mailboxId) {
    professionalRepository.deleteMailbox(mailboxId, auth.id);
    return { deleted: true };
  },
  async testMailbox(auth, mailboxId) {
    const mailbox = assertFound(professionalRepository.findMailbox(mailboxId, auth.id), "发件邮箱不存在");
    if (mailbox.status !== "connected") {
      return mapMailbox(professionalRepository.markMailboxTested(mailboxId, auth.id, "mock_connected", now()));
    }
    await smtpClient.verify(mailbox);
    return mapMailbox(professionalRepository.markMailboxTested(mailboxId, auth.id, "connected", now()));
  },

  listDrafts(auth) {
    return professionalRepository.listDrafts(auth.id).map(mapDraft);
  },
  createDraft(auth, input) {
    const customer = mapCustomer(assertFound(professionalRepository.findCustomer(input.customerId, auth.id), "客户不存在"));
    const createdAt = now();
    return mapDraft(professionalRepository.createDraft({ id: input.id || id("draft"), userId: auth.id, ...fillDraft(input, customer), createdAt, updatedAt: createdAt }));
  },
  updateDraft(auth, draftId, input) {
    const existing = assertFound(professionalRepository.findDraft(draftId, auth.id));
    const customer = mapCustomer(assertFound(professionalRepository.findCustomer(input.customerId || existing.customer_id, auth.id), "客户不存在"));
    const merged = fillDraft({ ...existing, customerId: existing.customer_id, qualityCheck: parseJson(existing.quality_check_json, []), ...input }, customer);
    return mapDraft(professionalRepository.updateDraft(draftId, auth.id, { ...merged, updatedAt: now() }));
  },
  deleteDraft(auth, draftId) {
    professionalRepository.deleteDraft(draftId, auth.id);
    return { deleted: true };
  },
  async sendDraft(auth, draftId, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    if (quotas.dailySendLimit === 0) throw upgradeError("email_send");
    const sentToday = professionalRepository.countSentSince(auth.id, localDate());
    if (sentToday >= quotas.dailySendLimit) {
      throw quotaError("email_send", `当前套餐每日发送上限 ${quotas.dailySendLimit} 封，今日额度已用完。`);
    }
    const draft = assertFound(professionalRepository.findDraft(draftId, auth.id), "开发信草稿不存在");
    if (draft.status === "sent_locked") throw Object.assign(new Error("草稿已发送并锁定，不能重复发送"), { status: 409 });
    const customer = assertFound(professionalRepository.findCustomer(draft.customer_id, auth.id), "客户不存在");
    if (!customer.contact_email) throw Object.assign(new Error("客户缺少已核验公开商务邮箱，不能发送"), { status: 400 });
    const mailbox = assertFound(professionalRepository.findMailbox(input.mailboxId, auth.id), "发件邮箱不存在");
    const sentAt = now();
    const smtpResult = mailbox.status === "connected"
      ? await smtpClient.send(mailbox, draft, customer)
      : null;
    const sent = professionalRepository.createSentEmail({
      id: id("sent"),
      userId: auth.id,
      mailboxId: mailbox.id,
      draftId,
      customerId: customer.id,
      recipientEmail: customer.contact_email,
      providerMessageId: smtpResult?.messageId || `mock-${id("msg")}`,
      status: smtpResult ? "sent_smtp" : "sent_mock",
      sentAt
    });
    professionalRepository.markDraftSent(draftId, auth.id, sentAt);
    return sent;
  },
  listSentEmails(auth) {
    return professionalRepository.listSentEmails(auth.id);
  },

  listInbox(auth) {
    return professionalRepository.listInbox(auth.id).map(mapInbox);
  },
  importInbox(auth, input) {
    const createdAt = now();
    return mapInbox(professionalRepository.createInboxMessage({ id: input.id || id("inbox"), userId: auth.id, ...fillInbox(input), createdAt, updatedAt: createdAt }));
  },
  translateInbox(auth, messageId) {
    const existing = mapInbox(assertFound(professionalRepository.findInboxMessage(messageId, auth.id), "收件箱消息不存在"));
    const translation = `【Mock 翻译】${existing.body}`;
    return mapInbox(professionalRepository.updateInboxMessage(messageId, auth.id, { ...existing, translation, status: "translated", updatedAt: now() }));
  },
  analyzeInbox(auth, messageId) {
    const existing = mapInbox(assertFound(professionalRepository.findInboxMessage(messageId, auth.id), "收件箱消息不存在"));
    const analysis = {
      intent: "索要目录与 MOQ",
      priority: "high",
      recommendedStage: "已回复",
      nextAction: "回复 catalog、MOQ、样品政策，并安排第 3 天复盘。"
    };
    return mapInbox(professionalRepository.updateInboxMessage(messageId, auth.id, { ...existing, analysis, status: "analyzed", updatedAt: now() }));
  },
  deleteInbox(auth, messageId) {
    professionalRepository.deleteInboxMessage(messageId, auth.id);
    return { deleted: true };
  },

  listCustomsImports(auth) {
    return professionalRepository.listCustomsImports(auth.id).map(mapCustomsImport);
  },
  importCustoms(auth, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    const parsedFile = parseCustomsFile(input);
    const records = parsedFile?.records?.length
      ? parsedFile.records
      : (input.records?.length ? input.records : defaultCustomsRecords(null));
    const incoming = records.length;
    if (quotas.customsRecordsPerMonth === 0) throw upgradeError("customs_import");
    if (quotas.customsRecordsPerMonth !== null) {
      const used = professionalRepository.countCustomsRecordsSince(auth.id, monthStart());
      if (used + incoming > quotas.customsRecordsPerMonth) {
        throw quotaError("customs_import", `当前套餐本月海关数据额度 ${quotas.customsRecordsPerMonth} 条，已用 ${used} 条，本次需 ${incoming} 条。`);
      }
    }
    const createdAt = now();
    const customsImport = professionalRepository.createCustomsImport({
      id: input.id || id("cusimp"),
      userId: auth.id,
      fileName: input.fileName || "customs-data.csv",
      fileType: parsedFile?.fileType || input.fileType || "csv",
      rowCount: records.length,
      recognizedFields: parsedFile?.recognizedFields || input.recognizedFields || { importerName: "进口商名称", country: "国家或地区", productName: "产品名称", hsCode: "HS 编码", transactionDate: "交易日期" },
      status: "reviewed",
      createdAt
    });
    const normalizedRecords = records.map((record) => ({
      id: record.id || id("cusrec"),
      importId: customsImport.id,
      importerName: record.importerName || record.importer_name || "Unknown Importer",
      country: record.country || "To be verified",
      productName: record.productName || record.product_name || "To be verified",
      hsCode: record.hsCode || record.hs_code || "",
      transactionDate: record.transactionDate || record.transaction_date || "",
      transactionCount: Number(record.transactionCount || record.transaction_count || 1),
      matchScore: Number(record.matchScore || record.match_score || 0),
      createdAt
    }));
    professionalRepository.createCustomsRecords(normalizedRecords);
    return {
      import: mapCustomsImport(customsImport),
      records: normalizedRecords,
      usedTemplate: Boolean(parsedFile?.usedTemplate),
      rowErrors: parsedFile?.rowErrors || [],
      skippedRows: parsedFile?.skippedRows || 0
    };
  },

  // 标准导入模板：固定 6 列表头 + 示例行 + 填写说明，导入时表头直读、无需识别。
  async customsTemplate() {
    const ExcelJS = (await import("exceljs")).default;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "AI 外贸客户开发平台";
    const sheet = workbook.addWorksheet("海关数据");
    const headers = ["进口商名称", "国家或地区", "产品名称", "HS编码", "交易日期", "交易数量"];
    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F8A78" } };
    sheet.getRow(1).height = 22;
    sheet.columns = [
      { width: 34 }, { width: 18 }, { width: 36 }, { width: 14 }, { width: 16 }, { width: 12 }
    ];
    sheet.addRow(["Euro Trading Import BV", "Netherlands", "Industrial spare parts", "391690", "2026-08-12", 7]);
    sheet.addRow(["示例贸易公司（导入前删除本行）", "United States", "Packaging components", "392390", "2026-08-03", 5]);
    const guide = workbook.addWorksheet("填写说明");
    guide.columns = [{ width: 16 }, { width: 10 }, { width: 80 }];
    guide.addRow(["字段", "是否必填", "说明"]);
    guide.getRow(1).font = { bold: true };
    [
      ["进口商名称", "必填", "公司全称；为空的行会被跳过并在导入结果中提示"],
      ["国家或地区", "建议填写", "中文或英文国名；影响聚合筛选与优先买家判断"],
      ["产品名称", "必填", "产品/品类描述，英文为佳"],
      ["HS编码", "选填", "6-10 位海关编码；填写后匹配分更高"],
      ["交易日期", "建议填写", "格式 YYYY-MM-DD（如 2026-08-12）；其他格式会提示但不拦截"],
      ["交易数量", "选填", "正整数，默认按 1 计"]
    ].forEach((row) => guide.addRow(row));
    const buffer = await workbook.xlsx.writeBuffer();
    return { fileName: "海关数据导入模板.xlsx", buffer };
  },
  listCustomsRecords(auth, importId) {
    assertFound(professionalRepository.findCustomsImport(importId, auth.id), "海关导入批次不存在");
    return professionalRepository.listCustomsRecords(importId).map(mapCustomsRecord);
  },
  deleteCustomsImport(auth, importId) {
    professionalRepository.deleteCustomsImport(importId, auth.id);
    return { deleted: true };
  },

  // ===== 客户背调（skill 调用客户自配 API 的 mock 桩，配额真实计数） =====
  researchUsage(auth) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    const liteUnlimited = quotas.liteResearchPerMonth === null;
    return {
      liteQuota: quotas.liteResearchPerMonth,
      liteUsed: liteUnlimited ? 0 : userRepository.countFeatureUsageSince(auth.id, "lite_research", monthStart()),
      liteUnlimited,
      deepUnlocked: hasFeature(user || {}, "deep_research"),
      deepUnlimited: hasFeature(user || {}, "deep_research"),
      deepUsed: userRepository.countFeatureUsageSince(auth.id, "deep_research", monthStart())
    };
  },
  async runLiteResearch(auth, input = {}) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);
    if (quotas.liteResearchPerMonth === 0) throw upgradeError("lite_research");
    if (quotas.liteResearchPerMonth !== null) {
      const used = userRepository.countFeatureUsageSince(auth.id, "lite_research", monthStart());
      if (used >= quotas.liteResearchPerMonth) {
        throw quotaError("lite_research", `本月轻量背调额度（${quotas.liteResearchPerMonth} 次/月）已用完，升级套餐可获得更高额度。`);
      }
    }
    userRepository.recordFeatureUsage(auth.id, "lite_research", now());
    return aiClient.research(auth.id, "lite", input, buildMockLiteResearch(input));
  },
  async runDeepResearch(auth, input = {}) {
    const user = userRepository.findById(auth.id);
    if (!hasFeature(user || {}, "deep_research")) throw upgradeError("deep_research");
    userRepository.recordFeatureUsage(auth.id, "deep_research", now());
    return aiClient.research(auth.id, "deep", input, buildMockDeepResearch(input));
  },

  // ===== 导出三级：CSV（全套餐）→ 专业 Excel（增长版）→ 飞书（转化版） =====
  exportCsv(auth) {
    const tasks = taskRepository.listByUser(auth.id, auth.role);
    const rows = [["任务", "公司", "国家", "城市", "官网", "产品范围", "匹配度", "可信度", "风险", "创建时间"]];
    for (const task of tasks) {
      for (const lead of leadRepository.listByTask(task.id)) {
        rows.push([task.product, lead.company, lead.country, lead.city, lead.website, lead.products, lead.fit_score, lead.confidence_score, JSON.parse(lead.risk_flags_json || "[]").join("；"), lead.created_at]);
      }
    }
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
    return { fileName: `leads-${localDate()}.csv`, csv: "\uFEFF" + csv };
  },
  async exportExcel(auth) {
    const customers = this.listCustomers(auth);
    const followups = this.listFollowups(auth);
    const drafts = this.listDrafts(auth);
    const buffer = await buildProfessionalWorkbook({ customers, followups, drafts });
    return {
      fileName: `workbook-${localDate()}.xlsx`,
      buffer
    };
  },
  async exportFeishu(auth) {
    const settings = professionalRepository.getAiSettings(auth.id);
    const customers = this.listCustomers(auth);
    const syncedAt = now();
    const result = await feishuClient.syncCustomers(settings || {}, customers);
    if (!result.degraded && settings) {
      professionalRepository.upsertAiSettings({
        id: settings.id,
        userId: auth.id,
        provider: settings.provider,
        baseUrl: settings.base_url,
        model: settings.model,
        apiKey: "",
        apiKeyStatus: settings.api_key_status,
        feishuAppToken: settings.feishu_app_token,
        feishuTableId: settings.feishu_table_id,
        feishuAccessToken: "",
        feishuTokenStatus: settings.feishu_token_status,
        feishuLastSyncAt: syncedAt,
        temperature: settings.temperature,
        maxTokens: settings.max_tokens,
        status: settings.status,
        lastTestAt: settings.last_test_at,
        createdAt: settings.created_at,
        updatedAt: syncedAt
      });
    }
    return { ...result, syncedAt };
  }
};

function randomBytesCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join("");
}

function hashString(value) {
  let hash = 0;
  for (let i = 0; i < String(value).length; i++) hash = (hash * 31 + String(value).charCodeAt(i)) >>> 0;
  return hash;
}

import { professionalRepository } from "../repositories/professionalRepository.js";
import { id } from "../utils/ids.js";

const stages = ["新线索", "已筛选", "待开发", "已联系", "已回复", "已报价", "已成交"];

function now() {
  return new Date().toISOString();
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
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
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
    apiKeyStatus: input.apiKey ? "configured_local" : (input.apiKeyStatus || "not_configured"),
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

export const professionalService = {
  ensureProfessionalWorkspace(userId) {
    const existing = professionalRepository.counts(userId);
    if (existing.products > 0) return;
    const product = this.createProduct({ id: userId }, fillProduct());
    const project = this.createProject({ id: userId }, fillProject({}, product.id));
    const customer = this.createCustomer({ id: userId }, fillCustomer({}, project.id));
    this.createFollowup({ id: userId }, fillFollowup({}, customer.id));
    const mailbox = this.createMailbox({ id: userId }, fillMailbox());
    this.saveAiSettings({ id: userId }, fillAiSettings({ provider: "codex", model: "codex-local", status: "mock_connected" }));
    this.createDraft({ id: userId }, fillDraft({}, customer));
    this.importInbox({ id: userId }, fillInbox({}, mailbox.id, customer.id));
    this.importCustoms({ id: userId }, { fileName: "sample-customs-data.csv", fileType: "csv" });
  },

  overview(auth) {
    const userId = auth.id;
    return {
      plan: "¥699 专业版",
      unlockedFeatures: ["远程安装", "不限量开发", "客户核验与评分", "AI个性化开发信", "CSV导出", "专业Excel工作簿", "海关数据导入筛选", "客户台账与跟进计划", "多产品、多项目管理", "一键发送邮件", "多邮箱切换", "AI收件箱/翻译/回复分析"],
      counts: professionalRepository.counts(userId),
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
    const merged = fillAiSettings({ ...existing, ...input, apiKeyStatus: input.apiKey ? "configured_local" : existing.apiKeyStatus });
    return mapAiSettings(professionalRepository.upsertAiSettings({ id: existing.id || id("ai"), userId: auth.id, ...merged, createdAt, updatedAt }));
  },
  testAiSettings(auth) {
    const settings = this.getAiSettings(auth);
    const updatedAt = now();
    const status = settings.provider === "codex" || settings.apiKeyStatus === "configured_local" ? "mock_connected" : "missing_api_key";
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
    const createdAt = now();
    return mapCustomer(professionalRepository.createCustomer({ id: input.id || id("acct"), userId: auth.id, ...fillCustomer(input), createdAt, updatedAt: createdAt }));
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
    return mapFollowup(professionalRepository.updateFollowup(followupId, auth.id, { ...merged, updatedAt: now() }));
  },
  deleteFollowup(auth, followupId) {
    professionalRepository.deleteFollowup(followupId, auth.id);
    return { deleted: true };
  },

  listMailboxes(auth) {
    return professionalRepository.listMailboxes(auth.id).map(mapMailbox);
  },
  createMailbox(auth, input) {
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
  testMailbox(auth, mailboxId) {
    assertFound(professionalRepository.findMailbox(mailboxId, auth.id), "发件邮箱不存在");
    return mapMailbox(professionalRepository.markMailboxTested(mailboxId, auth.id, "mock_connected", now()));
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
  sendDraft(auth, draftId, input) {
    const draft = assertFound(professionalRepository.findDraft(draftId, auth.id), "开发信草稿不存在");
    if (draft.status === "sent_locked") throw Object.assign(new Error("草稿已发送并锁定，不能重复发送"), { status: 409 });
    const customer = assertFound(professionalRepository.findCustomer(draft.customer_id, auth.id), "客户不存在");
    if (!customer.contact_email) throw Object.assign(new Error("客户缺少已核验公开商务邮箱，不能发送"), { status: 400 });
    const mailbox = assertFound(professionalRepository.findMailbox(input.mailboxId, auth.id), "发件邮箱不存在");
    const sentAt = now();
    const sent = professionalRepository.createSentEmail({
      id: id("sent"),
      userId: auth.id,
      mailboxId: mailbox.id,
      draftId,
      customerId: customer.id,
      recipientEmail: customer.contact_email,
      providerMessageId: `mock-${id("msg")}`,
      status: "sent_mock",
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
    const createdAt = now();
    const records = input.records?.length ? input.records : defaultCustomsRecords(null);
    const customsImport = professionalRepository.createCustomsImport({
      id: input.id || id("cusimp"),
      userId: auth.id,
      fileName: input.fileName || "customs-data.csv",
      fileType: input.fileType || "csv",
      rowCount: records.length,
      recognizedFields: input.recognizedFields || { importerName: "进口商名称", country: "国家或地区", productName: "产品名称", hsCode: "HS 编码", transactionDate: "交易日期" },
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
    return { import: mapCustomsImport(customsImport), records: normalizedRecords };
  },
  listCustomsRecords(auth, importId) {
    assertFound(professionalRepository.findCustomsImport(importId, auth.id), "海关导入批次不存在");
    return professionalRepository.listCustomsRecords(importId).map(mapCustomsRecord);
  },
  deleteCustomsImport(auth, importId) {
    professionalRepository.deleteCustomsImport(importId, auth.id);
    return { deleted: true };
  }
};

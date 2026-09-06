import { db } from "../db.js";

function listByUser(table, userId, order = "created_at DESC") {
  return db.prepare(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY ${order}`).all(userId);
}

function findByUser(table, id, userId) {
  return db.prepare(`SELECT * FROM ${table} WHERE id = ? AND user_id = ?`).get(id, userId);
}

function deleteByUser(table, id, userId) {
  return db.prepare(`DELETE FROM ${table} WHERE id = ? AND user_id = ?`).run(id, userId);
}

export const professionalRepository = {
  counts(userId) {
    return {
      products: db.prepare("SELECT COUNT(*) AS total FROM products WHERE user_id = ?").get(userId).total,
      projects: db.prepare("SELECT COUNT(*) AS total FROM projects WHERE user_id = ?").get(userId).total,
      customers: db.prepare("SELECT COUNT(*) AS total FROM customer_accounts WHERE user_id = ?").get(userId).total,
      followups: db.prepare("SELECT COUNT(*) AS total FROM followups WHERE user_id = ?").get(userId).total,
      mailboxes: db.prepare("SELECT COUNT(*) AS total FROM mailboxes WHERE user_id = ?").get(userId).total,
      drafts: db.prepare("SELECT COUNT(*) AS total FROM email_drafts WHERE user_id = ?").get(userId).total,
      inbox: db.prepare("SELECT COUNT(*) AS total FROM inbox_messages WHERE user_id = ?").get(userId).total,
      customsImports: db.prepare("SELECT COUNT(*) AS total FROM customs_imports WHERE user_id = ?").get(userId).total
    };
  },

  listProducts(userId) {
    return listByUser("products", userId, "created_at ASC");
  },
  findProduct(id, userId) {
    return findByUser("products", id, userId);
  },
  allProductCodes() {
    return db.prepare("SELECT product_code AS code FROM products WHERE product_code IS NOT NULL").all().map((row) => row.code);
  },
  createProduct(product) {
    db.prepare(`
      INSERT INTO products (id, user_id, name, product_code, price, supply_price, moq, delivery_days, certifications, image_url, remarks, keywords, category, applications, advantages, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(product.id, product.userId, product.name, product.productCode || null, product.price ?? null, product.supplyPrice ?? null, product.moq || null, product.deliveryDays ?? null, product.certifications || null, product.imageUrl || null, product.remarks || null, product.keywords, product.category, product.applications, product.advantages, product.status, product.createdAt, product.updatedAt);
    return this.findProduct(product.id, product.userId);
  },
  updateProduct(id, userId, patch) {
    db.prepare(`
      UPDATE products
      SET name = ?, product_code = ?, price = ?, supply_price = ?, moq = ?, delivery_days = ?, certifications = ?, image_url = ?, remarks = ?, keywords = ?, category = ?, applications = ?, advantages = ?, status = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.name, patch.productCode || null, patch.price ?? null, patch.supplyPrice ?? null, patch.moq || null, patch.deliveryDays ?? null, patch.certifications || null, patch.imageUrl || null, patch.remarks || null, patch.keywords, patch.category, patch.applications, patch.advantages, patch.status, patch.updatedAt, id, userId);
    return this.findProduct(id, userId);
  },
  deleteProduct(id, userId) {
    return deleteByUser("products", id, userId);
  },

  listProjects(userId) {
    return listByUser("projects", userId, "created_at ASC");
  },
  findProject(id, userId) {
    return findByUser("projects", id, userId);
  },
  createProject(project) {
    db.prepare(`
      INSERT INTO projects (id, user_id, name, product_id, target_market, customer_type, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(project.id, project.userId, project.name, project.productId, project.targetMarket, project.customerType, project.status, project.createdAt, project.updatedAt);
    return this.findProject(project.id, project.userId);
  },
  updateProject(id, userId, patch) {
    db.prepare(`
      UPDATE projects
      SET name = ?, product_id = ?, target_market = ?, customer_type = ?, status = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.name, patch.productId, patch.targetMarket, patch.customerType, patch.status, patch.updatedAt, id, userId);
    return this.findProject(id, userId);
  },
  deleteProject(id, userId) {
    return deleteByUser("projects", id, userId);
  },

  listCustomers(userId) {
    return listByUser("customer_accounts", userId, "fit_score DESC, created_at DESC");
  },
  findCustomer(id, userId) {
    return findByUser("customer_accounts", id, userId);
  },
  createCustomer(customer) {
    db.prepare(`
      INSERT INTO customer_accounts (id, user_id, project_id, company, customer_code, contact_name, contact_phone, notes, country, website, contact_email, grade, stage, fit_score, confidence_score, evidence_json, risk_flags_json, next_action, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(customer.id, customer.userId, customer.projectId, customer.company, customer.customerCode || null, customer.contactName || null, customer.contactPhone || null, customer.notes || null, customer.country, customer.website, customer.contactEmail, customer.grade, customer.stage, customer.fitScore, customer.confidenceScore, JSON.stringify(customer.evidence), JSON.stringify(customer.riskFlags), customer.nextAction, customer.createdAt, customer.updatedAt);
    return this.findCustomer(customer.id, customer.userId);
  },
  findCustomerByCode(code) {
    return db.prepare("SELECT * FROM customer_accounts WHERE customer_code = ?").get(String(code || "").trim().toUpperCase());
  },
  codeExists(code) {
    return Boolean(db.prepare("SELECT 1 FROM customer_accounts WHERE customer_code = ?").get(code)) ||
      Boolean(db.prepare("SELECT 1 FROM leads WHERE customer_code = ?").get(code));
  },
  listCustomerLogs(userId, customerId) {
    return db.prepare("SELECT * FROM customer_logs WHERE user_id = ? AND customer_id = ? ORDER BY created_at DESC").all(userId, customerId);
  },
  createCustomerLog(item) {
    db.prepare("INSERT INTO customer_logs (id, user_id, customer_id, content, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(item.id, item.userId, item.customerId, item.content, item.createdAt);
    return db.prepare("SELECT * FROM customer_logs WHERE id = ?").get(item.id);
  },
  deleteCustomerLog(id, userId) {
    return db.prepare("DELETE FROM customer_logs WHERE id = ? AND user_id = ?").run(id, userId);
  },
  updateCustomer(id, userId, patch) {
    db.prepare(`
      UPDATE customer_accounts
      SET project_id = ?, company = ?, country = ?, website = ?, contact_email = ?, grade = ?, stage = ?, fit_score = ?, confidence_score = ?, evidence_json = ?, risk_flags_json = ?, next_action = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.projectId, patch.company, patch.country, patch.website, patch.contactEmail, patch.grade, patch.stage, patch.fitScore, patch.confidenceScore, JSON.stringify(patch.evidence), JSON.stringify(patch.riskFlags), patch.nextAction, patch.updatedAt, id, userId);
    return this.findCustomer(id, userId);
  },
  deleteCustomer(id, userId) {
    return deleteByUser("customer_accounts", id, userId);
  },

  listFollowups(userId) {
    return db.prepare(`
      SELECT f.*, c.company, c.stage
      FROM followups f
      JOIN customer_accounts c ON c.id = f.customer_id
      WHERE f.user_id = ?
      ORDER BY f.due_date ASC, f.created_at DESC
    `).all(userId);
  },
  findFollowup(id, userId) {
    return findByUser("followups", id, userId);
  },
  hasPendingFollowupForCustomer(userId, customerId) {
    return db.prepare(`
      SELECT COUNT(*) AS total FROM followups
      WHERE user_id = ? AND customer_id = ? AND status = 'pending'
    `).get(userId, customerId).total > 0;
  },
  createFollowup(item) {
    db.prepare(`
      INSERT INTO followups (id, user_id, customer_id, due_date, action, status, note, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(item.id, item.userId, item.customerId, item.dueDate, item.action, item.status, item.note, item.createdAt, item.updatedAt);
    return this.findFollowup(item.id, item.userId);
  },
  updateFollowup(id, userId, patch) {
    db.prepare(`
      UPDATE followups
      SET customer_id = ?, due_date = ?, action = ?, status = ?, note = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.customerId, patch.dueDate, patch.action, patch.status, patch.note, patch.updatedAt, id, userId);
    return this.findFollowup(id, userId);
  },
  deleteFollowup(id, userId) {
    return deleteByUser("followups", id, userId);
  },

  listMailboxes(userId) {
    return listByUser("mailboxes", userId, "is_default DESC, created_at ASC");
  },
  findMailbox(id, userId) {
    return findByUser("mailboxes", id, userId);
  },
  createMailbox(mailbox) {
    if (mailbox.isDefault) db.prepare("UPDATE mailboxes SET is_default = 0 WHERE user_id = ?").run(mailbox.userId);
    db.prepare(`
      INSERT INTO mailboxes (id, user_id, label, email, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_secure, sender_name, is_default, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(mailbox.id, mailbox.userId, mailbox.label, mailbox.email, mailbox.smtpHost, mailbox.smtpPort, mailbox.smtpUser, mailbox.smtpPass, mailbox.smtpSecure ? 1 : 0, mailbox.senderName, mailbox.isDefault ? 1 : 0, mailbox.status, mailbox.createdAt, mailbox.updatedAt);
    return this.findMailbox(mailbox.id, mailbox.userId);
  },
  updateMailbox(id, userId, patch) {
    if (patch.isDefault) db.prepare("UPDATE mailboxes SET is_default = 0 WHERE user_id = ?").run(userId);
    db.prepare(`
      UPDATE mailboxes
      SET label = ?, email = ?, smtp_host = ?, smtp_port = ?, smtp_user = ?, smtp_pass = CASE WHEN ? IS NULL OR ? = '' THEN smtp_pass ELSE ? END, smtp_secure = ?, sender_name = ?, is_default = ?, status = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.label, patch.email, patch.smtpHost, patch.smtpPort, patch.smtpUser, patch.smtpPass, patch.smtpPass, patch.smtpPass, patch.smtpSecure ? 1 : 0, patch.senderName, patch.isDefault ? 1 : 0, patch.status, patch.updatedAt, id, userId);
    return this.findMailbox(id, userId);
  },
  deleteMailbox(id, userId) {
    return deleteByUser("mailboxes", id, userId);
  },
  markMailboxTested(id, userId, status, updatedAt) {
    db.prepare("UPDATE mailboxes SET status = ?, updated_at = ? WHERE id = ? AND user_id = ?").run(status, updatedAt, id, userId);
    return this.findMailbox(id, userId);
  },

  getAiSettings(userId) {
    return db.prepare("SELECT * FROM ai_provider_settings WHERE user_id = ?").get(userId);
  },
  upsertAiSettings(settings) {
    db.prepare(`
      INSERT INTO ai_provider_settings (id, user_id, provider, base_url, model, api_key, api_key_status, feishu_app_token, feishu_table_id, feishu_access_token, feishu_token_status, feishu_last_sync_at, temperature, max_tokens, status, last_test_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        provider = excluded.provider,
        base_url = excluded.base_url,
        model = excluded.model,
        api_key = CASE WHEN excluded.api_key IS NULL OR excluded.api_key = '' THEN ai_provider_settings.api_key ELSE excluded.api_key END,
        api_key_status = excluded.api_key_status,
        feishu_app_token = excluded.feishu_app_token,
        feishu_table_id = excluded.feishu_table_id,
        feishu_access_token = CASE WHEN excluded.feishu_access_token IS NULL OR excluded.feishu_access_token = '' THEN ai_provider_settings.feishu_access_token ELSE excluded.feishu_access_token END,
        feishu_token_status = CASE WHEN excluded.feishu_access_token IS NULL OR excluded.feishu_access_token = '' THEN ai_provider_settings.feishu_token_status ELSE excluded.feishu_token_status END,
        feishu_last_sync_at = COALESCE(excluded.feishu_last_sync_at, ai_provider_settings.feishu_last_sync_at),
        temperature = excluded.temperature,
        max_tokens = excluded.max_tokens,
        status = excluded.status,
        last_test_at = excluded.last_test_at,
        updated_at = excluded.updated_at
    `).run(
      settings.id,
      settings.userId,
      settings.provider,
      settings.baseUrl,
      settings.model,
      settings.apiKey || "",
      settings.apiKeyStatus,
      settings.feishuAppToken || "",
      settings.feishuTableId || "",
      settings.feishuAccessToken || "",
      settings.feishuTokenStatus,
      settings.feishuLastSyncAt || null,
      settings.temperature,
      settings.maxTokens,
      settings.status,
      settings.lastTestAt,
      settings.createdAt,
      settings.updatedAt
    );
    return this.getAiSettings(settings.userId);
  },

  listDrafts(userId) {
    return db.prepare(`
      SELECT d.*, c.company, c.contact_email
      FROM email_drafts d
      JOIN customer_accounts c ON c.id = d.customer_id
      WHERE d.user_id = ?
      ORDER BY d.created_at DESC
    `).all(userId);
  },
  findDraft(id, userId) {
    return findByUser("email_drafts", id, userId);
  },
  createDraft(draft) {
    db.prepare(`
      INSERT INTO email_drafts (id, user_id, customer_id, type, subject, body, quality_check_json, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(draft.id, draft.userId, draft.customerId, draft.type, draft.subject, draft.body, JSON.stringify(draft.qualityCheck), draft.status, draft.createdAt, draft.updatedAt);
    return this.findDraft(draft.id, draft.userId);
  },
  updateDraft(id, userId, patch) {
    db.prepare(`
      UPDATE email_drafts
      SET customer_id = ?, type = ?, subject = ?, body = ?, quality_check_json = ?, status = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.customerId, patch.type, patch.subject, patch.body, JSON.stringify(patch.qualityCheck), patch.status, patch.updatedAt, id, userId);
    return this.findDraft(id, userId);
  },
  deleteDraft(id, userId) {
    return deleteByUser("email_drafts", id, userId);
  },
  markDraftSent(id, userId, updatedAt) {
    db.prepare("UPDATE email_drafts SET status = 'sent_locked', updated_at = ? WHERE id = ? AND user_id = ?").run(updatedAt, id, userId);
    return this.findDraft(id, userId);
  },
  createSentEmail(email) {
    db.prepare(`
      INSERT INTO sent_emails (id, user_id, mailbox_id, draft_id, customer_id, recipient_email, provider_message_id, status, sent_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(email.id, email.userId, email.mailboxId, email.draftId, email.customerId, email.recipientEmail, email.providerMessageId, email.status, email.sentAt);
    return db.prepare("SELECT * FROM sent_emails WHERE id = ? AND user_id = ?").get(email.id, email.userId);
  },
  listSentEmails(userId) {
    return listByUser("sent_emails", userId, "sent_at DESC");
  },
  countSentSince(userId, sinceDate) {
    return db.prepare("SELECT COUNT(*) AS total FROM sent_emails WHERE user_id = ? AND sent_at >= ?").get(userId, sinceDate).total;
  },
  countCustomsRecordsSince(userId, sinceDate) {
    return db.prepare(`
      SELECT COALESCE(SUM(cr.row_count), 0) AS total
      FROM customs_imports cr
      WHERE cr.user_id = ? AND cr.created_at >= ?
    `).get(userId, sinceDate).total;
  },

  listInbox(userId) {
    return listByUser("inbox_messages", userId, "received_at DESC");
  },
  findInboxMessage(id, userId) {
    return findByUser("inbox_messages", id, userId);
  },
  createInboxMessage(message) {
    db.prepare(`
      INSERT INTO inbox_messages (id, user_id, mailbox_id, customer_id, from_email, subject, body, received_at, status, translation, analysis_json, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(message.id, message.userId, message.mailboxId, message.customerId, message.fromEmail, message.subject, message.body, message.receivedAt, message.status, message.translation, JSON.stringify(message.analysis), message.createdAt, message.updatedAt);
    return this.findInboxMessage(message.id, message.userId);
  },
  updateInboxMessage(id, userId, patch) {
    db.prepare(`
      UPDATE inbox_messages
      SET mailbox_id = ?, customer_id = ?, from_email = ?, subject = ?, body = ?, received_at = ?, status = ?, translation = ?, analysis_json = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `).run(patch.mailboxId, patch.customerId, patch.fromEmail, patch.subject, patch.body, patch.receivedAt, patch.status, patch.translation, JSON.stringify(patch.analysis), patch.updatedAt, id, userId);
    return this.findInboxMessage(id, userId);
  },
  deleteInboxMessage(id, userId) {
    return deleteByUser("inbox_messages", id, userId);
  },

  listCustomsImports(userId) {
    return listByUser("customs_imports", userId, "created_at DESC");
  },
  findCustomsImport(id, userId) {
    return findByUser("customs_imports", id, userId);
  },
  createCustomsImport(item) {
    db.prepare(`
      INSERT INTO customs_imports (id, user_id, file_name, file_type, row_count, recognized_fields_json, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(item.id, item.userId, item.fileName, item.fileType, item.rowCount, JSON.stringify(item.recognizedFields), item.status, item.createdAt);
    return this.findCustomsImport(item.id, item.userId);
  },
  createCustomsRecords(records) {
    const insert = db.prepare(`
      INSERT INTO customs_records (id, import_id, importer_name, country, product_name, hs_code, transaction_date, transaction_count, match_score, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec("BEGIN");
    try {
      for (const record of records) {
        insert.run(record.id, record.importId, record.importerName, record.country, record.productName, record.hsCode, record.transactionDate, record.transactionCount, record.matchScore, record.createdAt);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },
  listCustomsRecords(importId) {
    return db.prepare("SELECT * FROM customs_records WHERE import_id = ? ORDER BY match_score DESC, transaction_count DESC").all(importId);
  },
  deleteCustomsImport(id, userId) {
    return deleteByUser("customs_imports", id, userId);
  }
};

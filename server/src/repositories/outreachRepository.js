import { db } from "../db.js";

// 批次和审核记录独立存储，正文仍复用原有 email_drafts。
export const outreachRepository = {
  list(userId) {
    return db
      .prepare(
        "SELECT * FROM outreach_batches WHERE user_id=? ORDER BY created_at DESC",
      )
      .all(userId);
  },
  find(id, userId) {
    return db
      .prepare("SELECT * FROM outreach_batches WHERE id=? AND user_id=?")
      .get(id, userId);
  },
  items(batchId) {
    return db
      .prepare(
        `SELECT i.*, c.company, c.country, c.contact_email, d.subject, d.body,
      d.revision, d.status AS draft_status FROM outreach_items i
      JOIN customer_accounts c ON c.id=i.customer_id
      LEFT JOIN email_drafts d ON d.id=i.draft_id WHERE i.batch_id=? ORDER BY i.rowid`,
      )
      .all(batchId);
  },
  item(id, userId) {
    return db
      .prepare(
        "SELECT i.* FROM outreach_items i JOIN outreach_batches b ON b.id=i.batch_id WHERE i.id=? AND b.user_id=?",
      )
      .get(id, userId);
  },
  createBatch(row) {
    db.prepare(
      "INSERT INTO outreach_batches (id,user_id,name,settings_json,created_at) VALUES (?,?,?,?,?)",
    ).run(
      row.id,
      row.userId,
      row.name,
      JSON.stringify(row.settings),
      row.createdAt,
    );
  },
  createItem(row) {
    db.prepare(
      "INSERT INTO outreach_items (id,batch_id,customer_id,day_offset,parent_draft_id) VALUES (?,?,?,?,?)",
    ).run(
      row.id,
      row.batchId,
      row.customerId,
      row.dayOffset || 0,
      row.parentDraftId || null,
    );
  },
};

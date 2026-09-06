import { db } from "../db.js";

export const adminFinanceRepository = {
  find(id) { return db.prepare("SELECT * FROM admin_receipts WHERE id = ?").get(id); },
  list() { return db.prepare("SELECT * FROM admin_receipts ORDER BY received_date DESC, created_at DESC").all(); },
  create(row) {
    db.prepare(`INSERT INTO admin_receipts
      (id, user_id, plan_key, plan_name, list_price_cents, amount_cents, received_date, note, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(row.id, row.userId, row.planKey, row.planName, row.listPriceCents, row.amountCents, row.receivedDate, row.note, row.adminId, row.createdAt);
    return this.find(row.id);
  },
  void(id, adminId) {
    db.prepare("UPDATE admin_receipts SET status = 'void', voided_by = ?, voided_at = ? WHERE id = ? AND status = 'recorded'")
      .run(adminId, new Date().toISOString(), id);
    return this.find(id);
  }
};

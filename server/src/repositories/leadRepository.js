import { db } from "../db.js";

export const leadRepository = {
  listByTask(taskId) {
    return db.prepare("SELECT * FROM leads WHERE task_id = ? ORDER BY created_at ASC").all(taskId);
  },
  createMany(leads) {
    const insert = db.prepare(`
      INSERT INTO leads (id, task_id, company, country, city, website, products, fit_score, confidence_score, evidence_json, risk_flags_json, personalization_hook, outreach_subject, outreach_body, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    // node:sqlite 当前没有 better-sqlite3 的 transaction helper，这里用显式事务保证批量写入一致性。
    db.exec("BEGIN");
    try {
      for (const lead of leads) {
        insert.run(lead.id, lead.taskId, lead.company, lead.country, lead.city, lead.website, lead.products, lead.fitScore, lead.confidenceScore, JSON.stringify(lead.evidence), JSON.stringify(lead.riskFlags), lead.personalizationHook, lead.outreachSubject, lead.outreachBody, lead.createdAt);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
};

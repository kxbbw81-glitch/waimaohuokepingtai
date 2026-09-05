import { db } from "../db.js";

export const taskRepository = {
  listByUser(userId, role) {
    const sql = role === "admin"
      ? "SELECT * FROM tasks ORDER BY created_at DESC"
      : "SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC";
    return role === "admin" ? db.prepare(sql).all() : db.prepare(sql).all(userId);
  },
  findById(id) {
    return db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  },
  latestForUser(userId) {
    return db.prepare("SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC LIMIT 1").get(userId);
  },
  create(task) {
    db.prepare(`
      INSERT INTO tasks (id, user_id, product, market, customer_type, target_count, research_mode, acquisition_skill_id, acquisition_skill_name, exclude_conditions, website, notes, status, stage_label, status_text, verified_count, candidate_count, queue_position, current_company, requested_leads, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(task.id, task.userId, task.product, task.market, task.customerType, task.targetCount, task.researchMode, task.acquisitionSkillId, task.acquisitionSkillName, task.excludeConditions, task.website, task.notes, task.status, task.stageLabel, task.statusText, task.verifiedCount, task.candidateCount, task.queuePosition, task.currentCompany, task.requestedLeads, task.createdAt, task.updatedAt);
    return this.findById(task.id);
  },
  updateStatus(id, patch) {
    db.prepare(`
      UPDATE tasks
      SET status = ?, stage_label = ?, status_text = ?, verified_count = ?, candidate_count = ?, queue_position = ?, current_company = ?, updated_at = ?
      WHERE id = ?
    `).run(patch.status, patch.stageLabel, patch.statusText, patch.verifiedCount, patch.candidateCount, patch.queuePosition, patch.currentCompany, patch.updatedAt, id);
    return this.findById(id);
  }
};

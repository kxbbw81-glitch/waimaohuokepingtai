import { db } from "../db.js";

export const acquisitionSkillRepository = {
  list(includeInactive = false) {
    const sql = includeInactive
      ? "SELECT * FROM acquisition_skills ORDER BY is_default DESC, created_at ASC"
      : "SELECT * FROM acquisition_skills WHERE status = 'active' ORDER BY is_default DESC, created_at ASC";
    return db.prepare(sql).all();
  },
  findById(id) {
    return db.prepare("SELECT * FROM acquisition_skills WHERE id = ?").get(id);
  },
  findDefault() {
    return db.prepare("SELECT * FROM acquisition_skills WHERE status = 'active' ORDER BY is_default DESC, created_at ASC LIMIT 1").get();
  },
  create(skill) {
    db.prepare(`
      INSERT INTO acquisition_skills (id, name, agent_key, description, status, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(skill.id, skill.name, skill.agentKey, skill.description, skill.status, skill.isDefault ? 1 : 0, skill.createdAt, skill.updatedAt);
    return this.findById(skill.id);
  }
};

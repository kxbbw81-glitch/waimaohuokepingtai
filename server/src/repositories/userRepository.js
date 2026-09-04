import { db } from "../db.js";

export const userRepository = {
  findById(id) {
    return db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  },
  findByEmail(email) {
    return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  },
  listAll() {
    return db.prepare("SELECT * FROM users ORDER BY created_at DESC").all();
  },
  create(user) {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, role, experience_code, allowance_total, allowance_used, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.passwordHash, user.role, user.experienceCode, user.allowanceTotal, user.allowanceUsed, user.createdAt);
    return this.findById(user.id);
  },
  useAllowance(userId) {
    db.prepare("UPDATE users SET allowance_used = allowance_used + 1 WHERE id = ?").run(userId);
  }
};

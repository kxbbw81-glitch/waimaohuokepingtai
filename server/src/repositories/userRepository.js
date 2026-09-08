import { db } from "../db.js";
import { licenseService } from "../services/licenseService.js";

function entitled(row) {
  return row ? licenseService.applyEntitlements(row) : undefined;
}

export const userRepository = {
  findById(id) {
    return entitled(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
  },
  findByEmail(email) {
    return entitled(db.prepare("SELECT * FROM users WHERE lower(email) = lower(?)").get(email));
  },
  listAll() {
    return db.prepare("SELECT * FROM users ORDER BY created_at DESC").all().map(entitled);
  },
  create(user) {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, role, plan, access_mode, account_type, license_subject, experience_code, allowance_total, allowance_used, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(user.id, user.email, user.passwordHash, user.role, user.plan || "explorer", user.accessMode || "trial",
      user.accountType || (user.role === "admin" ? "platform_admin" : "guest"), user.licenseSubject || null,
      user.experienceCode, user.allowanceTotal, user.allowanceUsed, user.createdAt);
    return this.findById(user.id);
  },
  findCustomerAdmin() {
    return entitled(db.prepare("SELECT * FROM users WHERE account_type='customer_admin' ORDER BY created_at LIMIT 1").get());
  },
  updateCustomerCredentials(userId, email, passwordHash) {
    db.prepare("UPDATE users SET email=?, password_hash=?, password_changed_at=? WHERE id=? AND account_type='customer_admin'")
      .run(email, passwordHash, new Date().toISOString(), userId);
    return this.findById(userId);
  },
  updatePlan(userId, plan) {
    db.prepare("UPDATE users SET plan = ?, plan_updated_at = ? WHERE id = ?").run(plan, new Date().toISOString(), userId);
    return this.findById(userId);
  },
  useAllowance(userId) {
    db.prepare("UPDATE users SET allowance_used = allowance_used + 1 WHERE id = ?").run(userId);
  },
  countActiveTasks(userId) {
    return db.prepare(`
      SELECT COUNT(*) AS count FROM tasks
      WHERE user_id = ? AND execution_mode = 'agent' AND status IN ('queued', 'researching', 'verifying', 'writing')
    `).get(userId).count;
  },
  recordFeatureUsage(userId, feature, createdAt) {
    db.prepare("INSERT INTO feature_usage (id, user_id, feature, created_at) VALUES (?, ?, ?, ?)")
      .run(`usage_${userId}_${feature}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, userId, feature, createdAt);
  },
  countFeatureUsageSince(userId, feature, sinceDate) {
    return db.prepare(`
      SELECT COUNT(*) AS count FROM feature_usage
      WHERE user_id = ? AND feature = ? AND created_at >= ?
    `).get(userId, feature, sinceDate).count;
  }
};

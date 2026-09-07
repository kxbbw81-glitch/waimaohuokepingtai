import { leadRepository } from "../repositories/leadRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { mapTask, mapUser } from "./mapper.js";
import { PLAN_ORDER, getPlan } from "./planService.js";
import { guestTrialService } from "./guestTrialService.js";
import { db } from "../db.js";

export const adminService = {
  setAccess(adminId, userId, input) {
    const user = userRepository.findById(userId);
    if (!user || user.role === "admin") throw Object.assign(new Error("请选择客户账号"), { status: 400 });
    db.exec("BEGIN IMMEDIATE");
    try {
      const previous = db.prepare("SELECT * FROM access_grants WHERE id=?").get(input.requestId);
      if (previous && (previous.user_id !== userId || previous.admin_id !== adminId || previous.access_mode !== input.mode || previous.note !== input.note)) throw Object.assign(new Error("请求编号已被使用"), { status: 409 });
      if (!previous) {
        db.prepare("INSERT INTO access_grants VALUES (?, ?, ?, ?, ?, ?)").run(input.requestId, userId, adminId, input.mode, input.note, new Date().toISOString());
        db.prepare("UPDATE users SET access_mode=? WHERE id=?").run(input.mode, userId);
      }
      db.exec("COMMIT");
      return mapUser(userRepository.findById(userId));
    } catch (error) { db.exec("ROLLBACK"); throw error; }
  },
  overview() {
    const users = userRepository.listAll().map((user) => ({ ...mapUser(user), trial: guestTrialService.getQuota(user) }));
    const taskRows = taskRepository.listByUser(null, "admin");
    const tasks = taskRows.map((task) => {
      const leads = leadRepository.listByTask(task.id);
      return {
        ...mapTask(task),
        leadCount: leads.length,
        owner: users.find((user) => user.id === task.user_id) || null
      };
    });
    const planCounts = Object.fromEntries(PLAN_ORDER.map((key) => [key, users.filter((user) => !user.plan.isAdmin && user.plan.key === key).length]));
    const stats = {
      totalUsers: users.length,
      guests: users.filter((user) => user.role === "guest").length,
      admins: users.filter((user) => user.role === "admin").length,
      planCounts,
      totalTasks: tasks.length,
      completedTasks: tasks.filter((task) => task.status === "completed").length,
      totalLeads: tasks.reduce((sum, task) => sum + task.leadCount, 0)
    };
    return { stats, users, tasks, plans: PLAN_ORDER.map((key) => ({ key, name: getPlan(key).name, price: getPlan(key).price })) };
  },

  addTrialGroups(adminId, userId, input) {
    db.exec("BEGIN IMMEDIATE");
    try {
      let user = userRepository.findById(userId);
      if (!user) throw Object.assign(new Error("用户不存在"), { status: 404 });
      if (user.role === "admin") throw Object.assign(new Error("管理员不需要增加体验额度"), { status: 400 });
      const existing = db.prepare("SELECT * FROM trial_quota_adjustments WHERE id = ?").get(input.requestId);
      if (existing && (existing.user_id !== userId || existing.admin_id !== adminId || existing.groups_added !== input.groups)) {
        throw Object.assign(new Error("请求编号已被使用"), { status: 409 });
      }
      if (!existing) {
        // 兼容早期没有 guest_trials 的账号，保留其原体验编号与历史名额。
        if (!user.guest_id) {
          const quota = guestTrialService.getQuota(user);
          const now = new Date().toISOString();
          db.prepare(`INSERT INTO guest_trials
            (id, guest_id, device_hash, ip_address, remaining_quota, total_quota, user_id, created_at, updated_at)
            VALUES (?, ?, ?, '', ?, ?, ?, ?, ?)`)
            .run(`legacy_${user.id}`, user.experience_code, `legacy:${user.id}`, quota.remaining_quota, quota.total_quota, user.id, now, now);
          db.prepare("UPDATE users SET guest_id = ? WHERE id = ?").run(user.experience_code, user.id);
          user = userRepository.findById(userId);
        }
        guestTrialService.adminAddQuota(user.guest_id, input.groups * 20);
        db.prepare("INSERT INTO trial_quota_adjustments (id, user_id, admin_id, groups_added, customers_added, created_at) VALUES (?, ?, ?, ?, ?, ?)")
          .run(input.requestId, userId, adminId, input.groups, input.groups * 20, new Date().toISOString());
      }
      const trial = guestTrialService.getQuota(user);
      db.exec("COMMIT");
      return { trial, groupsAdded: input.groups, customersAdded: input.groups * 20, replayed: Boolean(existing) };
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },

  setPlan(userId, planKey) {
    if (!PLAN_ORDER.includes(planKey)) throw Object.assign(new Error("未知套餐"), { status: 400 });
    const user = userRepository.findById(userId);
    if (!user) throw Object.assign(new Error("用户不存在"), { status: 404 });
    if (user.role === "admin") throw Object.assign(new Error("管理员账号不参与套餐分配"), { status: 400 });
    return mapUser(userRepository.updatePlan(userId, planKey));
  }
};

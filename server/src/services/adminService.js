import { leadRepository } from "../repositories/leadRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { mapTask, mapUser } from "./mapper.js";
import { PLAN_ORDER, getPlan } from "./planService.js";

export const adminService = {
  overview() {
    const users = userRepository.listAll().map(mapUser);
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
    return { stats, users, tasks };
  },

  setPlan(userId, planKey) {
    if (!PLAN_ORDER.includes(planKey)) throw Object.assign(new Error("未知套餐"), { status: 400 });
    const user = userRepository.findById(userId);
    if (!user) throw Object.assign(new Error("用户不存在"), { status: 404 });
    if (user.role === "admin") throw Object.assign(new Error("管理员账号不参与套餐分配"), { status: 400 });
    return mapUser(userRepository.updatePlan(userId, planKey));
  }
};

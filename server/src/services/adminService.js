import { leadRepository } from "../repositories/leadRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { mapTask, mapUser } from "./mapper.js";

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
    const stats = {
      totalUsers: users.length,
      guests: users.filter((user) => user.role === "guest").length,
      admins: users.filter((user) => user.role === "admin").length,
      totalTasks: tasks.length,
      completedTasks: tasks.filter((task) => task.status === "completed").length,
      totalLeads: tasks.reduce((sum, task) => sum + task.leadCount, 0)
    };
    return { stats, users, tasks };
  }
};

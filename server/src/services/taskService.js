import { leadRepository } from "../repositories/leadRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { id } from "../utils/ids.js";
import { mapLead, mapTask, mapUser } from "./mapper.js";

const companies = ["Atlas Industrial Supply", "Nordic Motion Components", "Gulf Process Equipment", "Meridian Hose Trading", "Apex Factory Solutions", "Harborline Engineering", "Kinetic Parts Group", "Union Fluid Systems", "Crescent Technical Imports", "PrimeSource Manufacturing", "BlueGate Distributors", "Omega Maintenance Hub", "Frontier Buyer Services", "Riviera Procurement", "Continental Plant Care", "Summit Machinery Parts", "TrueNorth Workshop", "Metroline Industrial", "Pacific Applied Systems", "Vector MRO"];

function stageFor(status) {
  const map = {
    queued: ["正在排队", "排队中"],
    researching: ["检索公开网页", "检索公开网页"],
    verifying: ["核验企业与证据", "核验中"],
    writing: ["生成个性化开发信", "生成开发信"],
    completed: ["客户开发完成", "已完成 20 家"],
    cancelled: ["任务已取消", "已取消"]
  };
  return map[status];
}

function inferStatus(createdAt, currentStatus) {
  if (currentStatus === "cancelled") return currentStatus;
  const seconds = (Date.now() - new Date(createdAt).getTime()) / 1000;
  if (seconds < 4) return "queued";
  if (seconds < 8) return "researching";
  if (seconds < 12) return "verifying";
  if (seconds < 16) return "writing";
  return "completed";
}

function buildLeads(task) {
  const count = Math.max(1, Math.min(20, Number(task.target_count || task.requested_leads || 20)));
  return companies.slice(0, count).map((company, index) => ({
    id: id("lead"),
    taskId: task.id,
    company,
    country: task.market,
    city: ["Dubai", "Berlin", "Rotterdam", "Toronto", "Singapore"][index % 5],
    website: `https://example.com/${company.toLowerCase().replaceAll(" ", "-")}`,
    products: `${task.product}, industrial spare parts, maintenance procurement`,
    fitScore: 86 - (index % 8),
    confidenceScore: 82 - (index % 6),
    evidence: [
      `公开页面显示其采购或分销范围包含 ${task.product} 相关品类。`,
      `客户类型按“${task.customer_type || "进口商 / 分销商"}”筛选，研究模式为 ${task.research_mode || "standard"}。`,
      "官网存在联系方式、行业说明和企业服务页面，可作为人工核验入口。"
    ],
    riskFlags: index % 5 === 0 ? ["需人工确认进口资质"] : [],
    personalizationHook: `可围绕其 ${task.market} 市场的维护备件供应场景切入，强调稳定供货和技术资料响应。`,
    outreachSubject: `Supply option for ${task.product} in ${task.market}`,
    outreachBody: `Hi ${company} team,\n\nI noticed your public website shows activity around industrial supply and maintenance procurement in ${task.market}. We support buyers sourcing ${task.product} with stable documentation, sample handling, and flexible export packaging.\n\nWould it be useful if I send a short spec sheet and pricing reference for your review?\n\nBest regards,\nSales Team`,
    createdAt: new Date(Date.now() + index * 1000).toISOString()
  }));
}

export const taskService = {
  getSession(auth) {
    const user = userRepository.findById(auth.id);
    const tasks = taskRepository.listByUser(auth.id, auth.role);
    const latest = tasks[0];
    const currentTask = latest ? this.getTask(auth, latest.id) : null;
    const session = mapUser(user);
    if (user.role !== "guest") session.allowance.remaining = 999;
    else session.allowance = { total: 999, used: user.allowance_used, remaining: 999 };
    return { user: mapUser(user), session, tasks: tasks.map((task) => mapTask(task)), currentTask };
  },
  createTask(auth, input) {
    const user = userRepository.findById(auth.id);
    const targetCount = Math.max(1, Math.min(20, Number(input.targetCount || 20)));
    const now = new Date().toISOString();
    const task = taskRepository.create({
      id: id("task"),
      userId: user.id,
      product: input.product,
      market: input.market,
      customerType: input.customerType || "进口商 / 分销商",
      targetCount,
      researchMode: input.researchMode || "standard",
      excludeConditions: input.excludeConditions || "",
      website: input.website || "",
      notes: input.notes || "",
      status: "queued",
      stageLabel: "正在排队",
      statusText: "排队中",
      verifiedCount: 0,
      candidateCount: 0,
      queuePosition: 1,
      currentCompany: "等待服务器 Agent 领取",
      requestedLeads: targetCount,
      createdAt: now,
      updatedAt: now
    });
    if (user.role !== "admin") userRepository.useAllowance(user.id);
    return this.getTask(auth, task.id);
  },
  getTask(auth, taskId) {
    const task = taskRepository.findById(taskId);
    if (!task) throw Object.assign(new Error("任务不存在"), { status: 404 });
    if (auth.role !== "admin" && task.user_id !== auth.id) throw Object.assign(new Error("无权查看该任务"), { status: 403 });
    const status = inferStatus(task.created_at, task.status);
    const existingLeads = leadRepository.listByTask(task.id).map(mapLead);
    let verifiedCount = existingLeads.length;
    if (status === "completed" && existingLeads.length === 0) {
      leadRepository.createMany(buildLeads(task));
      verifiedCount = Number(task.target_count || task.requested_leads || 20);
    } else if (status !== "cancelled") {
      const requested = Number(task.target_count || task.requested_leads || 20);
      verifiedCount = Math.min(requested, Math.floor(((Date.now() - new Date(task.created_at).getTime()) / 16000) * requested));
    }
    const [stageLabel, statusText] = stageFor(status);
    const updated = taskRepository.updateStatus(task.id, {
      status,
      stageLabel,
      statusText,
      verifiedCount,
      candidateCount: Math.max(verifiedCount + 4, status === "queued" ? 0 : 8),
      queuePosition: status === "queued" ? 1 : null,
      currentCompany: status === "completed" ? `${Number(task.target_count || task.requested_leads || 20)} 家客户已完成核验` : companies[verifiedCount % companies.length],
      updatedAt: new Date().toISOString()
    });
    return mapTask(updated, leadRepository.listByTask(task.id).map(mapLead));
  },
  cancelTask(auth, taskId) {
    const task = taskRepository.findById(taskId);
    if (!task) throw Object.assign(new Error("任务不存在"), { status: 404 });
    if (auth.role !== "admin" && task.user_id !== auth.id) throw Object.assign(new Error("无权取消该任务"), { status: 403 });
    const [stageLabel, statusText] = stageFor("cancelled");
    const updated = taskRepository.updateStatus(task.id, {
      status: "cancelled",
      stageLabel,
      statusText,
      verifiedCount: task.verified_count,
      candidateCount: task.candidate_count,
      queuePosition: null,
      currentCompany: "任务已由用户取消",
      updatedAt: new Date().toISOString()
    });
    return mapTask(updated, leadRepository.listByTask(task.id).map(mapLead));
  },
  listLeads(auth, taskId) {
    return this.getTask(auth, taskId).leads;
  }
};

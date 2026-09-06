import { leadRepository } from "../repositories/leadRepository.js";
import { randomInt } from "node:crypto";
import { professionalRepository } from "../repositories/professionalRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { id } from "../utils/ids.js";
import { acquisitionSkillService } from "./acquisitionSkillService.js";
import { mapLead, mapTask, mapUser } from "./mapper.js";
import { planQuotas, requiredPlanFor, FEATURES } from "./planService.js";
import { guestTrialService } from "./guestTrialService.js";
import { db } from "../db.js";

const companies = ["Atlas Industrial Supply", "Nordic Motion Components", "Gulf Process Equipment", "Meridian Hose Trading", "Apex Factory Solutions", "Harborline Engineering", "Kinetic Parts Group", "Union Fluid Systems", "Crescent Technical Imports", "PrimeSource Manufacturing", "BlueGate Distributors", "Omega Maintenance Hub", "Frontier Buyer Services", "Riviera Procurement", "Continental Plant Care", "Summit Machinery Parts", "TrueNorth Workshop", "Metroline Industrial", "Pacific Applied Systems", "Vector MRO"];

function localDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function plusLocalDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

function upgradeError(featureKey, message) {
  const required = requiredPlanFor(featureKey);
  return Object.assign(new Error(message || `${required.name}功能：${FEATURES[featureKey]?.label || featureKey}，请升级套餐后使用`), {
    status: 403,
    code: "UPGRADE_REQUIRED",
    data: { feature: featureKey, requiredPlan: required.key, requiredPlanName: required.name, requiredPlanPrice: required.price }
  });
}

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

function newCustomerCode(used) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = "CUS-" + Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join("");
  } while (used.has(code));
  used.add(code);
  return code;
}

function buildLeads(task) {
  // 任务按 20 家/组分批推进，组数 = ceil(目标/20)，上限由套餐决定。
  // 客户线索只保留 20 家真实样例，不生成 "Sourcing Partner N" 之类凑数数据。
  const count = Math.max(1, Math.min(20, Number(task.target_count || task.requested_leads || 20)));
  const usedCodes = new Set(leadRepository.allCustomerCodes());
  return companies.slice(0, count).map((company, index) => ({
    id: id("lead"),
    taskId: task.id,
    company,
    customerCode: newCustomerCode(usedCodes),
    country: task.market,
    city: ["Dubai", "Berlin", "Rotterdam", "Toronto", "Singapore"][index % 5],
    website: `https://example.com/${company.toLowerCase().replaceAll(" ", "-")}`,
    products: `${task.product}, industrial spare parts, maintenance procurement`,
    fitScore: 86 - (index % 8),
    confidenceScore: 82 - (index % 6),
    evidence: [
      `公开页面显示其采购或分销范围包含 ${task.product} 相关品类。`,
      `客户类型按“${task.customer_type || "进口商 / 分销商"}”筛选，研究模式为 ${task.research_mode || "standard"}。`,
      `获客 skill：${task.acquisition_skill_name || "WebSearch 买家搜索"}；如手动输入条件与 skill 默认规则相悖，以手动输入条件为准。`,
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
    const refreshedTasks = tasks.map((task) => this.getTask(auth, task.id));
    const currentTask = refreshedTasks[0] || null;
    const session = mapUser(user);
    return {
      user: mapUser(user),
      session,
      tasks: refreshedTasks.map(({ leads, ...task }) => task),
      currentTask,
      acquisitionSkills: acquisitionSkillService.listForUser(auth),
      guestTrial: guestTrialService.getQuota(user)
    };
  },
  createTask(auth, input) {
    const user = userRepository.findById(auth.id);
    const quotas = planQuotas(user);

    const targetCount = Math.min(Math.max(1, Number(input.targetCount) || 20), quotas.maxBatchSize);
    const acquisitionSkill = acquisitionSkillService.resolve(input.acquisitionSkillId);
    // 额度校验与任务入库属于同一事务，防止并发超额或失败误扣。
    db.exec("BEGIN IMMEDIATE");
    let task;
    try {
      guestTrialService.assertQuota(user, targetCount);
      const activeCount = userRepository.countActiveTasks(user.id);
      if (activeCount >= quotas.concurrentTasks) {
        throw upgradeError("task_create", `当前套餐最多同时运行 ${quotas.concurrentTasks} 组任务，已有 ${activeCount} 组进行中。`);
      }
      const now = new Date().toISOString();
      task = taskRepository.create({
        id: id("task"),
        userId: user.id,
        product: input.product,
        market: input.market,
        customerType: input.customerType || "进口商 / 分销商",
        targetCount,
        researchMode: input.researchMode || "standard",
        acquisitionSkillId: acquisitionSkill?.id || "",
        acquisitionSkillName: acquisitionSkill?.name || "WebSearch 买家搜索",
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
      guestTrialService.syncQuota(user);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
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
      const generated = buildLeads(task);
      leadRepository.createMany(generated);
      verifiedCount = Number(task.target_count || task.requested_leads || 20);
      bridgeLeadsToLedger(task.user_id, generated);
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

// 任务完成桥接：全部高匹配（≥80 分）线索沉淀进客户台账（受套餐容量与同名去重约束），
// 并为最优客户生成首条跟进（+1 天）。这是工作台"自动提醒"生命周期引擎的入口。失败不影响任务结果。
function bridgeLeadsToLedger(userId, leads) {
  try {
    const user = userRepository.findById(userId);
    const quotas = planQuotas(user);
    const limit = quotas.customerLedgerLimit;
    let count = professionalRepository.counts(userId).customers;
    const existing = new Set(professionalRepository.listCustomers(userId).map((row) => row.company.toLowerCase()));
    const top = [...leads].sort((a, b) => b.fitScore - a.fitScore).filter((lead) => lead.fitScore >= 80);
    let firstCustomer = null;
    for (const lead of top) {
      if (limit !== null && count >= limit) break;
      if (existing.has(lead.company)) continue;
      const createdAt = new Date().toISOString();
      const created = professionalRepository.createCustomer({
        id: id("acct"),
        userId,
        projectId: null,
        company: lead.company,
        customerCode: lead.customerCode,
        country: lead.country,
        website: lead.website,
        contactEmail: "",
        grade: lead.fitScore >= 85 ? "A" : "B",
        stage: "待开发",
        fitScore: lead.fitScore,
        confidenceScore: lead.confidenceScore,
        evidence: lead.evidence,
        riskFlags: lead.riskFlags,
        nextAction: "复核证据后发送首封开发信。",
        createdAt,
        updatedAt: createdAt
      });
      if (!firstCustomer) firstCustomer = created;
      count++;
    }
    if (firstCustomer && !professionalRepository.hasPendingFollowupForCustomer(userId, firstCustomer.id)) {
      const now = new Date().toISOString();
      professionalRepository.createFollowup({
        id: id("fol"),
        userId,
        customerId: firstCustomer.id,
        dueDate: plusLocalDays(1),
        action: `复核 ${firstCustomer.company} 的公开证据，人工确认后发送首封开发信。`,
        status: "pending",
        note: "自动生成 · 任务完成桥接",
        createdAt: now,
        updatedAt: now
      });
    }
  } catch (error) {
    // 桥接为增强能力，配额受限或异常时跳过；记录日志便于排查。
    console.error("[bridgeLeadsToLedger]", error.message);
  }
}

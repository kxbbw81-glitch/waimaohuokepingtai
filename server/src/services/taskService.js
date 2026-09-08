import { randomUUID } from "node:crypto";
import { leadRepository } from "../repositories/leadRepository.js";
import { professionalRepository } from "../repositories/professionalRepository.js";
import { taskRepository } from "../repositories/taskRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { id } from "../utils/ids.js";
import { acquisitionSkillService } from "./acquisitionSkillService.js";
import { mapLead, mapTask, mapUser } from "./mapper.js";
import { planQuotas, getPlan } from "./planService.js";
import { guestTrialService } from "./guestTrialService.js";
import { researchAgentClient } from "./researchAgentClient.js";
import { db } from "../db.js";
import { licenseService } from "./licenseService.js";

const active = new Map();
function plusLocalDays(days) { const d=new Date();d.setDate(d.getDate()+days);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; }
function upgrade(message, requiredPlan="growth") { return Object.assign(new Error(message),{status:403,code:"UPGRADE_REQUIRED",data:{feature:"task_create",requiredPlan,requiredPlanName:getPlan(requiredPlan).name}}); }
function update(task,status,label,extra={}) {
  return taskRepository.updateStatus(task.id,{status,stageLabel:label,statusText:label,verifiedCount:task.verified_count,
    candidateCount:task.candidate_count,queuePosition:null,currentCompany:label,updatedAt:new Date().toISOString(),...extra});
}
export const taskService = {
  getSession(auth) {
    const user=userRepository.findById(auth.id);
    const tasks=taskRepository.listByUser(auth.id,auth.role).map(t=>this.getTask(auth,t.id));
    return {user:mapUser(user),session:mapUser(user),tasks:tasks.map(({leads,...t})=>t),currentTask:tasks[0]||null,
      acquisitionSkills:acquisitionSkillService.listForUser(auth),guestTrial:guestTrialService.getQuota(user)};
  },
  createTask(auth,input) {
    const user=userRepository.findById(auth.id), quotas=planQuotas(user);
    licenseService.assertUser(user);
    const targetCount=Math.min(Math.max(1,Number(input.targetCount)||20),quotas.maxBatchSize);
    const skill=acquisitionSkillService.resolve(input.acquisitionSkillId);
    if(user.role!=="admin" && skill && getPlan(skill.minPlan).rank>getPlan(user.plan).rank) throw upgrade("当前套餐不能使用所选获客Skill",skill.minPlan);
    if(input.acquisitionSkillId && skill?.id!==input.acquisitionSkillId) throw Object.assign(new Error("所选Skill已停用或不存在"),{status:400});
    if(!researchAgentClient.configured(user.id)) throw Object.assign(new Error("真实获客尚未配置，请在企业与AI设置中启用搜索服务和模型；本次未扣额度"),{status:503,code:"AGENT_NOT_CONFIGURED"});
    db.exec("BEGIN IMMEDIATE");
    let task;
    try {
      guestTrialService.assertQuota(user,targetCount);
      if(userRepository.countActiveTasks(user.id)>=quotas.concurrentTasks) throw upgrade(`当前套餐最多同时运行 ${quotas.concurrentTasks} 组任务`);
      const now=new Date().toISOString();
      task=taskRepository.create({id:id("task"),userId:user.id,product:input.product,market:input.market,customerType:input.customerType||"进口商 / 分销商",
        targetCount,researchMode:input.researchMode||"standard",acquisitionSkillId:skill?.id||"",acquisitionSkillName:skill?.name||"公开买家研究",
        excludeConditions:input.excludeConditions||"",website:input.website||"",notes:input.notes||"",status:"queued",stageLabel:"等待Agent",statusText:"等待Agent",
        verifiedCount:0,candidateCount:0,queuePosition:1,currentCompany:"等待真实研究",requestedLeads:targetCount,createdAt:now,updatedAt:now});
      db.prepare("UPDATE tasks SET execution_mode='agent' WHERE id=?").run(task.id);
      if(user.role!=="admin")userRepository.useAllowance(user.id);
      guestTrialService.syncQuota(user);db.exec("COMMIT");
    }catch(error){db.exec("ROLLBACK");throw error;}
    return this.getTask(auth,task.id);
  },
  getTask(auth,taskId) {
    const task=taskRepository.findById(taskId);
    if(!task)throw Object.assign(new Error("任务不存在"),{status:404});
    if(auth.role!=="admin"&&task.user_id!==auth.id)throw Object.assign(new Error("无权查看该任务"),{status:403});
    const ledger=professionalRepository.listCustomers(task.user_id);
    const leads=leadRepository.listByTask(task.id).map(row=>({...mapLead(row),isDemo:task.execution_mode!=="agent",
      inLedger:ledger.some(c=>c.customer_code===row.customer_code||c.company.toLowerCase()===row.company.toLowerCase())}));
    const view=mapTask(task,leads);
    if(task.execution_mode!=="agent") return {...view,verifiedCount:0,status:"legacy_demo",stageLabel:"历史演示数据",statusText:"历史样例 · 未真实核验",degraded:true};
    return view;
  },
  cancelTask(auth,taskId) {
    this.getTask(auth,taskId);const task=taskRepository.findById(taskId);
    if(!["queued","researching","verifying","writing"].includes(task.status))throw Object.assign(new Error("当前任务不在运行中"),{status:409});
    active.get(taskId)?.abort();update(task,"cancelled","已取消");
    return this.getTask(auth,task.id);
  },
  listLeads(auth,taskId){return this.getTask(auth,taskId).leads;},
  async runTask(taskId) {
    let task=taskRepository.findById(taskId);
    if(!task||task.status!=="queued"||active.has(taskId))return;
    const abort=new AbortController();active.set(taskId,abort);
    try {
      const skill=acquisitionSkillService.resolve(task.acquisition_skill_id);
      task=update(task,"verifying","验证目标规则：手动条件优先");
      const sites=new Set();let completed=0,candidates=0;
      const total=Math.ceil(task.target_count/20);
      for(let group=0;group<total;group++){
        licenseService.assertUser(userRepository.findById(task.user_id));
        if(abort.signal.aborted)break;
        db.prepare("UPDATE tasks SET current_group=?,group_verified_count=0 WHERE id=?").run(group+1,task.id);
        task=update(task,"researching",`第 ${group+1}/${total} 组 · Agent检索与证据核对`);
        const requested=Math.min(20,task.target_count-completed);
        const batch=await researchAgentClient.batch(task,skill,requested,[...sites],abort.signal);
        if(abort.signal.aborted)break;
        const leads=[];
        for(const item of batch.leads.slice(0,requested)){
          const host=new URL(item.website).hostname.toLowerCase().replace(/^www\./,"");
          if(sites.has(host))continue;sites.add(host);
          leads.push({...item,id:id("lead"),taskId:task.id,customerCode:"CUS-"+randomUUID().slice(0,8).toUpperCase(),createdAt:new Date().toISOString()});
        }
        if(leads.length){leadRepository.createMany(leads);bridgeLeadsToLedger(task.user_id,leads);}
        completed+=leads.length;candidates+=batch.candidateCount;
        db.prepare("UPDATE tasks SET group_verified_count=? WHERE id=?").run(leads.length,task.id);
        task=update(task,"researching",`第 ${group+1}/${total} 组完成 · ${completed}/${task.target_count} 家有证据`,{verifiedCount:completed,candidateCount:candidates});
      }
      if(!abort.signal.aborted)update(task,task.verified_count===task.target_count?"completed":"partial",
        task.verified_count===task.target_count?`已完成 ${task.verified_count} 家`:`已核验 ${task.verified_count}/${task.target_count} 家，未找到足够证据，不补样例`);
    }catch(error){
      if(!abort.signal.aborted){task=taskRepository.findById(taskId);update(task,task.verified_count?"partial":"failed","研究未完成："+String(error.message).slice(0,240));}
    }finally{active.delete(taskId);guestTrialService.syncQuota(userRepository.findById(task.user_id));}
  }
};
export function startResearchWorker() {
  // 重启后不冒充完成，也不重复执行不确定的外部请求。
  db.prepare("UPDATE tasks SET verified_count=(SELECT COUNT(*) FROM leads WHERE task_id=tasks.id) WHERE execution_mode='agent' AND status IN ('researching','verifying','writing')").run();
  db.prepare("UPDATE tasks SET status='interrupted',status_text='服务重启，未完成部分已释放额度',stage_label='任务中断' WHERE execution_mode='agent' AND status IN ('researching','verifying','writing')").run();
  const timer=setInterval(()=>{
    for(const t of db.prepare("SELECT id FROM tasks WHERE status='queued' AND execution_mode='agent' ORDER BY created_at LIMIT 10").all()){
      if(active.size>=10)break;void taskService.runTask(t.id).catch(error=>console.error("研究任务失败",error.message));
    }
  },1000);timer.unref();
  return ()=>{clearInterval(timer);for(const controller of active.values())controller.abort();};
}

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
      if (existing.has(lead.company.toLowerCase())) continue;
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
      existing.add(lead.company.toLowerCase());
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

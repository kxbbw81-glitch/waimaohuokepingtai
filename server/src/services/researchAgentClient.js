import { z } from "zod";
import fs from "node:fs";
import { publicEvidence } from "./publicEvidence.js";
import { acquisitionEngine } from "./acquisitionEngine.js";

const leadSchema = z.object({
  company:z.string().trim().min(2).max(220), country:z.string().max(120), city:z.string().max(120).default(""), website:z.string().url(),
  products:z.string().max(2000), fitScore:z.number().int().min(0).max(100), confidenceScore:z.number().int().min(0).max(100),
  sources:z.array(z.object({url:z.string().url(),quote:z.string().trim().min(15).max(1200)})).min(1).max(3),
  riskFlags:z.array(z.string().max(300)).max(10).default([]), personalizationHook:z.string().max(1200).default(""),
  outreachSubject:z.string().max(220).default(""), outreachBody:z.string().max(6000).default("")
});
export const researchAgentClient = {
  configured(userId) { return Boolean(process.env.RESEARCH_AGENT_URL) || acquisitionEngine.configured(userId); },
  async batch(task, skill, limit, excludedWebsites, signal) {
    if (!this.configured(task.user_id)) throw new Error("真实获客尚未配置，请启用搜索服务和AI模型");
    let raw;
    if (!process.env.RESEARCH_AGENT_URL) {
      raw = await acquisitionEngine.batch(task, skill, limit, excludedWebsites, signal);
    } else {
    const instructions = skill?.sourcePath && fs.existsSync(skill.sourcePath) ? fs.readFileSync(skill.sourcePath,"utf8").slice(0,24000) : skill?.description || "";
    const response = await fetch(process.env.RESEARCH_AGENT_URL, {
      method:"POST",signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),
      headers:{"Content-Type":"application/json",...(process.env.RESEARCH_AGENT_TOKEN?{Authorization:`Bearer ${process.env.RESEARCH_AGENT_TOKEN}`}:{})},
      body:JSON.stringify({ taskId:task.id, limit, excludedWebsites, mode:task.research_mode,
        rules:{product:task.product,market:task.market,customerType:task.customer_type,exclusions:task.exclude_conditions,notes:task.notes,sellerWebsite:task.website},
        skill:instructions, priority:"用户手动条件优先于Skill。必须真实检索公开网页，返回原文证据；不得编造公司、负责人、认证或供应优势。没有足够结果则返回不足数量。", outputSchema:{leads:[{company:"",country:"",city:"",website:"",products:"",fitScore:0,confidenceScore:0,sources:[{url:"",quote:"网页原文"}],riskFlags:[],personalizationHook:"",outreachSubject:"",outreachBody:""}]} })
    });
    if (!response.ok) throw new Error(`获客Agent响应失败（${response.status}），未生成样例替代`);
      raw = await response.json();
    }
    const payload=z.object({leads:z.array(leadSchema).max(20)}).parse(raw);
    const accepted=[];
    for (const lead of payload.leads.slice(0,limit)) {
      if(signal.aborted)throw new Error("任务已取消");
      try {
        await publicEvidence(lead.website);
        const evidence=[];
        for(const source of lead.sources){
          const text=await publicEvidence(source.url);
          if(!text.toLowerCase().includes(source.quote.replace(/\s+/g," ").toLowerCase()))throw new Error("证据原文无法核对");
          evidence.push(`${source.url}\n${source.quote}`);
        }
        accepted.push({...lead,evidence,riskFlags:[...lead.riskFlags,"匹配评分为AI辅助判断，采购意向及邮箱须人工核验"]});
      } catch { /* 无法取得证据的候选不进入已核验结果。 */ }
    }
    return {leads:accepted,candidateCount:raw.candidateCount ?? payload.leads.length};
  }
};

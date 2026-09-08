import { professionalRepository } from "../repositories/professionalRepository.js";
import { z } from "zod";
import { codexBridge } from "./codexBridge.js";

const providerDefaults = {
  openai: "https://api.openai.com/v1",
  deepseek: "https://api.deepseek.com/v1",
  moonshot: "https://api.moonshot.cn/v1",
  zhipu: "https://open.bigmodel.cn/api/paas/v4",
  ernie: "https://aip.baidubce.com/v2",
  spark: "https://spark-api-open.xf-yun.com/v1",
  hunyuan: "https://api.hunyuan.cloud.tencent.com/v1",
  minimax: "https://api.minimaxi.chat/v1",
  tongyi: "https://dashscope.aliyuncs.com/compatible-mode/v1",
  ollama: "http://127.0.0.1:11434/v1",
  compatible: ""
};

function normalizeBaseUrl(settings) {
  return String(settings.base_url || providerDefaults[settings.provider] || "").replace(/\/+$/, "");
}

function extractJson(text) {
  const raw = String(text || "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const candidate = fenced || raw.match(/\{[\s\S]*\}/)?.[0] || raw;
  return JSON.parse(candidate);
}

function normalizeLiteReport(payload) {
  const parsed = z.object({ checks:z.array(z.object({item:z.string(),result:z.string(),source:z.string()})).length(3), conclusion:z.string() }).parse(payload);
  return { type:"lite", ...parsed, checks:parsed.checks.map(c=>({...c,source:"AI辅助建议，未网页核验："+c.source})), degraded:false, mode:"ai_assessment" };
}
function normalizeDeepReport(payload) {
  const parsed = z.object({
    qualityScore:z.number().min(0).max(100),grade:z.enum(["A","B","C"]),riskFlags:z.array(z.string()),
    dimensions:z.array(z.object({label:z.string(),weight:z.number().positive(),score:z.number().nonnegative(),evidence:z.array(z.string())}).refine(d=>d.score<=d.weight)).length(5),
    importRecords:z.object({last12Months:z.number().nonnegative(),avgOrderValue:z.string()}),decisionMaker:z.object({title:z.string(),channel:z.string()}),
    recommendations:z.array(z.string()),sources:z.array(z.string())
  }).parse(payload);
  return {type:"deep",...parsed,degraded:false,mode:"ai_assessment",riskFlags:[...parsed.riskFlags,"AI辅助分析，采购规模、信用与负责人尚未独立核验"]};
}
function unavailable(type, input, reason) {
  const base={type,company:input.company||"",degraded:true,mode:"unavailable",degradationReason:reason,ranAt:new Date().toISOString()};
  if(type==="lite")return {...base,checks:["邮箱 / MX","企业注册信息","社媒活跃度"].map(item=>({item,result:"待人工核验",source:"未执行真实查询"})),conclusion:"服务不可用，未生成核验结论"};
  return {...base,qualityScore:0,grade:"C",riskFlags:["未完成背调，不应据此评级或联系"],dimensions:["贸易活跃度","公司真实性","需求匹配度","信用风险","可触达性"].map(label=>({label,weight:20,score:0,evidence:["未核验"]})),importRecords:{last12Months:0,avgOrderValue:"未知"},decisionMaker:{title:"未知",channel:"未知"},recommendations:["连接AI服务并补充公开证据后重试"],sources:[]};
}

function buildPrompt(type, input) {
  const company = input.company || "Unknown Company";
  const email = input.email || "";
  if (type === "lite") {
    return `你是外贸客户背调助手。请只基于用户提供的信息与可公开核验逻辑，输出 JSON，不要 Markdown。
目标公司：${company}
邮箱：${email}
返回结构：
{"checks":[{"item":"邮箱域名 / MX 记录","result":"...","source":"..."},{"item":"注册信息速查","result":"...","source":"..."},{"item":"社媒活跃度","result":"...","source":"..."}],"conclusion":"..."}
要求：不能编造具体不可验证事实；不确定时写“待人工复核”。`;
  }
  return `你是外贸客户深度背调助手。请输出 JSON，不要 Markdown。
目标公司：${company}
返回结构：
{"qualityScore":0-100,"grade":"A/B/C","riskFlags":[],"dimensions":[{"label":"贸易活跃度","weight":25,"score":0-25,"evidence":[]},{"label":"公司真实性","weight":20,"score":0-20,"evidence":[]},{"label":"需求匹配度","weight":20,"score":0-20,"evidence":[]},{"label":"信用风险","weight":20,"score":0-20,"evidence":[]},{"label":"可触达性","weight":15,"score":0-15,"evidence":[]}],"importRecords":{"last12Months":0,"avgOrderValue":"待核验"},"decisionMaker":{"title":"待核验","channel":"待核验"},"recommendations":[],"sources":[]}
要求：风险、采购规模、负责人不能凭空断言；证据不足时写“待人工复核”。`;
}

async function chatCompletion(settings, prompt, systemPrompt = "你只输出合法 JSON，字段必须匹配用户要求。", signal) {
  if (settings.provider === "codex") return codexBridge.generate(settings.user_id, systemPrompt, prompt, signal);
  const baseUrl = normalizeBaseUrl(settings);
  if (!baseUrl) throw new Error("AI Base URL 未配置");
  if (settings.provider !== "ollama" && !settings.api_key) throw new Error("AI API Key 未配置");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000),
    headers: {
      "Content-Type": "application/json",
      ...(settings.api_key ? { Authorization: `Bearer ${settings.api_key}` } : {})
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: Number(settings.temperature ?? 0.3),
      max_tokens: Number(settings.max_tokens ?? 4000),
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: prompt }
      ]
    })
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`AI 调用失败：${response.status}，请检查服务配置、权限及额度`);
  }
  const payload = await response.json();
  return payload.choices?.[0]?.message?.content || "";
}

import { licenseService } from "./licenseService.js";
import { userRepository } from "../repositories/userRepository.js";

export const aiClient = {
  configured(userId) {
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings) return false;
    if (settings.provider === "codex") return codexBridge.status(userId).ready;
    return Boolean(normalizeBaseUrl(settings) && (settings.provider === "ollama" || settings.api_key));
  },
  async test(userId) {
    licenseService.assertUser(userRepository.findById(userId));
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings || !this.configured(userId)) return { ok: false, status: "not_configured", degraded: true, error: "当前AI或本机Codex桥接尚未配置完成" };
    try {
      const reply = await chatCompletion(settings, "{\"ping\":\"请返回 {\\\"ok\\\":true}\"}");
      if (extractJson(reply).ok !== true) throw new Error("AI测试响应无效，不能确认连接成功");
      return { ok: true, status: "connected", degraded: false };
    } catch (error) {
      return { ok: false, status: "degraded_mock", degraded: true, error: error.message };
    }
  },

  // 通用对话：返回 { ok, text, degraded, reason }。产品知识库语境由调用方拼进 prompt。
  async chat(userId, systemPrompt, userPrompt, options = {}) {
    licenseService.assertUser(userRepository.findById(userId));
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings || !this.configured(userId)) {
      return { ok: false, text: "", degraded: true, reason: "AI接口或本机Codex桥接未启用；本地模板不代表模型生成。" };
    }
    try {
      const text = await chatCompletion(settings, userPrompt, systemPrompt, options.signal);
      return { ok: Boolean(text && text.trim()), text, degraded: !text || !text.trim(), reason: text ? "" : "AI 返回为空" };
    } catch (error) {
      return { ok: false, text: "", degraded: true, reason: error.message };
    }
  },

  async research(userId, type, input) {
    licenseService.assertUser(userRepository.findById(userId));
    const settings=professionalRepository.getAiSettings(userId);
    if(!settings || !this.configured(userId))return unavailable(type,input,"未配置可执行的AI接口或本机Codex桥接");
    try {
      const parsed=extractJson(await chatCompletion(settings,buildPrompt(type,input)));
      return {...(type==="lite"?normalizeLiteReport(parsed):normalizeDeepReport(parsed)),company:input.company||"",provider:settings.provider,ranAt:new Date().toISOString()};
    } catch(error) { return unavailable(type,input,"AI调用失败或结果格式无效，请检查配置后重试"); }
  }
};

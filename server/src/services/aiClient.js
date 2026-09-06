import { professionalRepository } from "../repositories/professionalRepository.js";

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

function normalizeLiteReport(payload, fallback) {
  const checks = Array.isArray(payload.checks) ? payload.checks.slice(0, 3) : [];
  if (checks.length !== 3) return fallback;
  return {
    ...fallback,
    checks: checks.map((item, index) => ({
      item: String(item.item || fallback.checks[index]?.item || "核查项"),
      result: String(item.result || fallback.checks[index]?.result || "待人工复核"),
      source: String(item.source || fallback.checks[index]?.source || "AI 生成")
    })),
    conclusion: String(payload.conclusion || fallback.conclusion),
    degraded: false,
    provider: payload.provider
  };
}

function normalizeDeepReport(payload, fallback) {
  const dimensions = Array.isArray(payload.dimensions) ? payload.dimensions.slice(0, 5) : [];
  if (dimensions.length !== 5) return fallback;
  const qualityScore = Number(payload.qualityScore ?? fallback.qualityScore);
  return {
    ...fallback,
    qualityScore: Number.isFinite(qualityScore) ? Math.max(0, Math.min(100, Math.round(qualityScore))) : fallback.qualityScore,
    grade: ["A", "B", "C"].includes(payload.grade) ? payload.grade : fallback.grade,
    riskFlags: Array.isArray(payload.riskFlags) ? payload.riskFlags.map(String) : fallback.riskFlags,
    dimensions: dimensions.map((item, index) => ({
      label: String(item.label || fallback.dimensions[index]?.label || "评分维度"),
      weight: Number(item.weight || fallback.dimensions[index]?.weight || 20),
      score: Number(item.score ?? fallback.dimensions[index]?.score ?? 0),
      evidence: Array.isArray(item.evidence) ? item.evidence.map(String) : fallback.dimensions[index]?.evidence || []
    })),
    importRecords: payload.importRecords || fallback.importRecords,
    decisionMaker: payload.decisionMaker || fallback.decisionMaker,
    recommendations: Array.isArray(payload.recommendations) ? payload.recommendations.map(String) : fallback.recommendations,
    sources: Array.isArray(payload.sources) ? payload.sources.map(String) : fallback.sources,
    degraded: false,
    provider: payload.provider
  };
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

async function chatCompletion(settings, prompt) {
  const baseUrl = normalizeBaseUrl(settings);
  if (!baseUrl) throw new Error("AI Base URL 未配置");
  if (settings.provider !== "ollama" && !settings.api_key) throw new Error("AI API Key 未配置");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(settings.api_key ? { Authorization: `Bearer ${settings.api_key}` } : {})
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: Number(settings.temperature ?? 0.3),
      max_tokens: Number(settings.max_tokens ?? 4000),
      messages: [
        { role: "system", content: "你只输出合法 JSON，字段必须匹配用户要求。" },
        { role: "user", content: prompt }
      ]
    })
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`AI 调用失败：${response.status} ${body.slice(0, 200)}`);
  }
  const payload = await response.json();
  return payload.choices?.[0]?.message?.content || "";
}

export const aiClient = {
  async test(userId) {
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings || settings.provider === "codex") return { ok: true, status: "mock_connected", degraded: false };
    try {
      await chatCompletion(settings, "{\"ping\":\"请返回 {\\\"ok\\\":true}\"}");
      return { ok: true, status: "connected", degraded: false };
    } catch (error) {
      return { ok: false, status: "degraded_mock", degraded: true, error: error.message };
    }
  },

  // 通用对话：返回 { ok, text, degraded, reason }。产品知识库语境由调用方拼进 prompt。
  async chat(userId, systemPrompt, userPrompt) {
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings || settings.provider === "codex") {
      return { ok: false, text: "", degraded: true, reason: "本机 Codex 模式下智能沟通使用内置策略模板生成。" };
    }
    try {
      const text = await chatCompletion(settings, `${systemPrompt}

${userPrompt}`);
      return { ok: Boolean(text && text.trim()), text, degraded: !text || !text.trim(), reason: text ? "" : "AI 返回为空" };
    } catch (error) {
      return { ok: false, text: "", degraded: true, reason: error.message };
    }
  },

  async research(userId, type, input, fallback) {
    const settings = professionalRepository.getAiSettings(userId);
    if (!settings || settings.provider === "codex") {
      return { ...fallback, degraded: false, provider: "codex", mode: "local_mock" };
    }
    try {
      const parsed = extractJson(await chatCompletion(settings, buildPrompt(type, input)));
      const normalized = type === "lite"
        ? normalizeLiteReport({ ...parsed, provider: settings.provider }, fallback)
        : normalizeDeepReport({ ...parsed, provider: settings.provider }, fallback);
      return { ...normalized, rawProvider: settings.provider };
    } catch (error) {
      return {
        ...fallback,
        degraded: true,
        provider: settings.provider,
        degradationReason: error.message
      };
    }
  }
};

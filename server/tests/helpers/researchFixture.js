import { researchAgentClient } from "../../src/services/researchAgentClient.js";

// 仅测试使用的显式 Agent 替身，不访问网络、不作为业务客户数据。
export function fixtureLeads(task, count, offset = 0) {
  return Array.from({ length: count }, (_, index) => {
    const n = offset + index;
    return {
      company: `Test buyer ${task.id} ${n}`, country: task.market, city: "",
      website: `https://buyer-${n}-${task.id}.invalid`, products: task.product,
      fitScore: 85, confidenceScore: 80,
      evidence: ["https://fixture.invalid · Explicit unit test evidence; TEST ONLY"],
      riskFlags: ["TEST ONLY"], personalizationHook: "Test fixture",
      outreachSubject: "Test draft", outreachBody: "Editable test draft; do not send."
    };
  });
}

export function installResearchFixture() {
  const original = { configured: researchAgentClient.configured, batch: researchAgentClient.batch };
  researchAgentClient.configured = () => true;
  researchAgentClient.batch = async (task, skill, limit, excluded) => ({
    leads: fixtureLeads(task, limit, excluded.length), candidateCount: limit
  });
  return () => Object.assign(researchAgentClient, original);
}

import { planView } from "./planService.js";

export function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    accountType: row.account_type || (row.role === "admin" ? "platform_admin" : "guest"),
    licenseStatus: row.license_status || null,
    accessMode: row.access_mode || "trial",
    plan: planView(row),
    experienceCode: row.experience_code,
    allowance: {
      total: row.allowance_total,
      used: row.allowance_used,
      remaining: Math.max(0, row.allowance_total - row.allowance_used)
    },
    createdAt: row.created_at
  };
}

export function mapTask(row, leads = []) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    product: row.product,
    market: row.market,
    customerType: row.customer_type || "进口商 / 分销商",
    targetCount: row.target_count || row.requested_leads || 20,
    researchMode: row.research_mode || "standard",
    acquisitionSkillId: row.acquisition_skill_id || "",
    acquisitionSkillName: row.acquisition_skill_name || "WebSearch 买家搜索",
    excludeConditions: row.exclude_conditions || "",
    website: row.website,
    notes: row.notes,
    status: row.status,
    executionMode: row.execution_mode || "legacy_demo",
    degraded: row.execution_mode !== "agent" || ["failed", "partial", "interrupted"].includes(row.status),
    stageLabel: row.stage_label,
    statusText: row.status_text,
    verifiedCount: row.verified_count,
    currentGroup: row.current_group || 0,
    groupVerifiedCount: row.group_verified_count || 0,
    candidateCount: row.candidate_count,
    queuePosition: row.queue_position,
    currentCompany: row.current_company,
    requestedLeads: row.requested_leads,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    leads
  };
}

export function mapLead(row) {
  return {
    id: row.id,
    taskId: row.task_id,
    company: row.company,
    customerCode: row.customer_code || "",
    country: row.country,
    city: row.city,
    website: row.website,
    products: row.products,
    fitScore: row.fit_score,
    confidenceScore: row.confidence_score,
    evidence: JSON.parse(row.evidence_json || "[]"),
    riskFlags: JSON.parse(row.risk_flags_json || "[]"),
    personalizationHook: row.personalization_hook,
    outreachSubject: row.outreach_subject,
    outreachBody: row.outreach_body,
    createdAt: row.created_at
  };
}

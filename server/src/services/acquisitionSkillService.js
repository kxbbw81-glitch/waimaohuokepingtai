import { acquisitionSkillRepository } from "../repositories/acquisitionSkillRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { getPlan } from "./planService.js";
import { syncAcquisitionSkillsFromFolder } from "../db.js";
import { id } from "../utils/ids.js";

function mapSkill(row) {
  return {
    id: row.id,
    name: row.name,
    agentKey: row.agent_key,
    minPlan: row.min_plan || 'explorer',
    description: row.description,
    status: row.status,
    isDefault: Boolean(row.is_default),
    sourcePath: row.source_path || "",
    sourceType: row.source_type || "local_folder",
    matchReason: row.match_reason || "",
    importedAt: row.imported_at || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export const acquisitionSkillService = {
  listForUser(auth) {
    syncAcquisitionSkillsFromFolder();
    const user = userRepository.findById(auth.id);
    const rank = getPlan(user?.plan).rank;
    return acquisitionSkillRepository
      .list(auth.role === "admin")
      .filter((row) => auth.role === "admin" || getPlan(row.min_plan).rank <= rank)
      .map(mapSkill);
  },
  resolve(skillId) {
    const selected = skillId ? acquisitionSkillRepository.findById(skillId) : null;
    const row = selected && selected.status === "active" ? selected : acquisitionSkillRepository.findDefault();
    return row ? mapSkill(row) : null;
  },
  create(input) {
    const now = new Date().toISOString();
    return mapSkill(acquisitionSkillRepository.create({
      id: input.id || id("leadskill"),
      name: input.name,
      agentKey: input.agentKey,
      description: input.description,
      status: input.status || "active",
      isDefault: Boolean(input.isDefault),
      createdAt: now,
      updatedAt: now
    }));
  }
};

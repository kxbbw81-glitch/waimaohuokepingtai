import { z } from "zod";
import { acquisitionSkillService } from "../services/acquisitionSkillService.js";
import { ok } from "../utils/respond.js";

const skillSchema = z.object({
  name: z.string().min(2).max(120),
  agentKey: z.string().min(2).max(120),
  description: z.string().min(2).max(500),
  status: z.enum(["active", "disabled"]).optional(),
  isDefault: z.boolean().optional()
});

export const acquisitionSkillController = {
  list(req, res) {
    ok(res, { skills: acquisitionSkillService.listForUser(req.auth) });
  },
  create(req, res) {
    skillSchema.parse(req.body);
    throw Object.assign(new Error("获客 skill 必须放入平台安装目录的 acquisition-skills 文件夹，后台不再手动创建。"), { status: 400 });
  }
};

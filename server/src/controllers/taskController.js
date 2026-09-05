import { z } from "zod";
import { taskService } from "../services/taskService.js";
import { ok } from "../utils/respond.js";

const taskSchema = z.object({
  product: z.string().min(2, "产品或关键词至少 2 个字符").max(300),
  market: z.string().min(2, "目标市场至少 2 个字符").max(160),
  customerType: z.string().max(120).optional(),
  targetCount: z.coerce.number().int().min(1).max(500).optional(),
  researchMode: z.enum(["fast", "standard", "deep"]).optional(),
  acquisitionSkillId: z.string().max(120).optional().or(z.literal("")),
  excludeConditions: z.string().max(1000).optional(),
  website: z.string().url("公司官网必须是有效 URL").optional().or(z.literal("")),
  notes: z.string().max(2000).optional()
});

export const taskController = {
  session(req, res) {
    ok(res, taskService.getSession(req.auth));
  },
  create(req, res) {
    const input = taskSchema.parse(req.body);
    ok(res, { task: taskService.createTask(req.auth, input) });
  },
  detail(req, res) {
    ok(res, { task: taskService.getTask(req.auth, req.params.id) });
  },
  cancel(req, res) {
    ok(res, { task: taskService.cancelTask(req.auth, req.params.id) });
  },
  leads(req, res) {
    ok(res, { leads: taskService.listLeads(req.auth, req.params.id) });
  }
};

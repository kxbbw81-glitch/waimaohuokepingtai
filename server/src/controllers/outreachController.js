import { z } from "zod";
import { outreachService } from "../services/outreachService.js";
import { ok } from "../utils/respond.js";

const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  customerIds: z.array(z.string().min(1)).min(1).max(500),
  productId: z.string().min(1),
  seller: z.string().trim().min(10).max(4000),
  goal: z.enum([
    "确认产品兴趣",
    "发送产品目录",
    "邀请样品评估",
    "寻找采购负责人",
  ]),
  language: z.enum(["English", "Deutsch", "Español", "Français", "中文"]),
  rules: z.string().max(2000).default(""),
  confirmed: z.literal(true),
});
const handle = (fn) => (req, res, next) => {
  try {
    ok(res, fn(req));
  } catch (error) {
    next(error);
  }
};
export const outreachController = {
  catalog: handle((req) => outreachService.catalog(req.auth)),
  list: handle((req) => ({ batches: outreachService.list(req.auth) })),
  create: handle((req) =>
    outreachService.create(req.auth, createSchema.parse(req.body)),
  ),
  detail: handle((req) => outreachService.detail(req.auth, req.params.id)),
  rewrite: handle((req) =>
    outreachService.rewrite(
      req.auth,
      req.params.id,
      z.object({ rules: z.string().max(2000) }).parse(req.body),
    ),
  ),
  review: handle((req) =>
    outreachService.review(
      req.auth,
      req.params.id,
      z
        .object({
          action: z.enum(["approve", "skip"]),
          revision: z.number().int().positive().optional(),
        })
        .parse(req.body),
    ),
  ),
  edit: handle((req) =>
    outreachService.edit(
      req.auth,
      req.params.id,
      z
        .object({
          revision: z.number().int().positive(),
          subject: z.string().trim().min(2).max(220),
          body: z.string().trim().min(10).max(6000),
        })
        .parse(req.body),
    ),
  ),
  followup: handle((req) =>
    outreachService.followup(
      req.auth,
      req.params.id,
      z
        .object({ day: z.union([z.literal(3), z.literal(7), z.literal(14)]) })
        .parse(req.body),
    ),
  ),
};

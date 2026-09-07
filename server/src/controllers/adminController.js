import { adminService } from "../services/adminService.js";
import { ok } from "../utils/respond.js";
import { z } from "zod";
import { PLAN_ORDER } from "../services/planService.js";
import { adminFinanceService } from "../services/adminFinanceService.js";

const quotaSchema = z.object({ groups: z.number().int().min(1).max(100), requestId: z.string().uuid() });
const receiptSchema = z.object({
  requestId: z.string().uuid(), userId: z.string().min(1).max(100), planKey: z.enum(PLAN_ORDER),
  amountCents: z.number().int().min(1).max(100000000),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "收款日期无效"),
  note: z.string().trim().max(500).default("")
});

export const adminController = {
  setAccess(req, res) {
    const input = z.object({ mode: z.enum(["trial", "licensed"]), note: z.string().trim().min(2).max(500), requestId: z.string().uuid() }).parse(req.body);
    ok(res, { user: adminService.setAccess(req.auth.id, req.params.id, input) });
  },
  overview(req, res) {
    ok(res, adminService.overview());
  },
  addTrialGroups(req, res) {
    ok(res, adminService.addTrialGroups(req.auth.id, req.params.id, quotaSchema.parse(req.body)));
  },
  finance(req, res) { ok(res, adminFinanceService.summary()); },
  recordReceipt(req, res) {
    ok(res, { receipt: adminFinanceService.record(req.auth.id, receiptSchema.parse(req.body)) });
  },
  voidReceipt(req, res) {
    ok(res, { receipt: adminFinanceService.void(req.auth.id, req.params.id) });
  },
  setPlan(req, res) {
    ok(res, { user: adminService.setPlan(req.params.id, String(req.body?.plan || "")) });
  }
};

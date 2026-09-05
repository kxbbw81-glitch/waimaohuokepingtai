import { adminService } from "../services/adminService.js";
import { ok } from "../utils/respond.js";

export const adminController = {
  overview(req, res) {
    ok(res, adminService.overview());
  },
  setPlan(req, res) {
    ok(res, { user: adminService.setPlan(req.params.id, String(req.body?.plan || "")) });
  }
};

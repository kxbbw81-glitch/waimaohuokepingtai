import { adminService } from "../services/adminService.js";
import { ok } from "../utils/respond.js";

export const adminController = {
  overview(req, res) {
    ok(res, adminService.overview());
  }
};

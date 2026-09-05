import { workbenchService } from "../services/workbenchService.js";
import { ok } from "../utils/respond.js";

export const workbenchController = {
  summary(req, res) {
    ok(res, workbenchService.summary(req.auth));
  }
};

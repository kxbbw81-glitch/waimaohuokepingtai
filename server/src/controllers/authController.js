import { z } from "zod";
import { authService } from "../services/authService.js";
import { ok } from "../utils/respond.js";

const adminLoginSchema = z.object({
  email: z.string().email("请输入有效邮箱"),
  password: z.string().min(8, "密码至少 8 位")
});

export const authController = {
  guest(req, res) {
    ok(res, authService.createGuest());
  },
  async adminLogin(req, res) {
    const input = adminLoginSchema.parse(req.body);
    ok(res, await authService.loginAdmin(input.email, input.password));
  }
};

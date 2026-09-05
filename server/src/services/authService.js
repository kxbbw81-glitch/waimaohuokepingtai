import bcrypt from "bcryptjs";
import { userRepository } from "../repositories/userRepository.js";
import { experienceCode, id } from "../utils/ids.js";
import { signUser } from "../middleware/auth.js";
import { mapUser } from "./mapper.js";
import { professionalService } from "./professionalService.js";

export const authService = {
  async ensureAdmin() {
    const email = process.env.ADMIN_EMAIL || "admin@example.com";
    const existing = userRepository.findByEmail(email);
    if (existing) return existing;
    const password = process.env.ADMIN_PASSWORD || "Admin@123456";
    const passwordHash = await bcrypt.hash(password, 10);
    return userRepository.create({
      id: id("usr"),
      email,
      passwordHash,
      role: "admin",
      plan: "conversion",
      experienceCode: experienceCode(),
      allowanceTotal: 999,
      allowanceUsed: 0,
      createdAt: new Date().toISOString()
    });
  },
  createGuest() {
    const user = userRepository.create({
      id: id("usr"),
      email: null,
      passwordHash: null,
      role: "guest",
      plan: "explorer",
      experienceCode: experienceCode(),
      allowanceTotal: 1,
      allowanceUsed: 0,
      createdAt: new Date().toISOString()
    });
    professionalService.ensureProfessionalWorkspace(user.id);
    return { user: mapUser(user), token: signUser(user) };
  },
  async loginAdmin(email, password) {
    const user = userRepository.findByEmail(email);
    if (!user || user.role !== "admin") throw Object.assign(new Error("管理员账号不存在"), { status: 401 });
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) throw Object.assign(new Error("管理员密码错误"), { status: 401 });
    return { user: mapUser(user), token: signUser(user) };
  }
};

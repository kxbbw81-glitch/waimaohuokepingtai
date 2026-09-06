import { adminFinanceRepository as receipts } from "../repositories/adminFinanceRepository.js";
import { userRepository } from "../repositories/userRepository.js";
import { PLAN_ORDER, getPlan } from "./planService.js";

function customer(userId) {
  const user = userRepository.findById(userId);
  if (!user) throw Object.assign(new Error("用户不存在"), { status: 404 });
  if (user.role === "admin") throw Object.assign(new Error("不能为管理员登记客户收款"), { status: 400 });
  return user;
}

export const adminFinanceService = {
  summary() {
    const users = userRepository.listAll().filter((user) => user.role !== "admin");
    const rows = receipts.list();
    const valid = rows.filter((row) => row.status === "recorded");
    const paidUsers = new Set(valid.map((row) => row.user_id));
    const plans = PLAN_ORDER.map((key) => {
      const plan = getPlan(key);
      const planRows = valid.filter((row) => row.plan_key === key);
      const assigned = users.filter((user) => user.plan === key);
      return {
        key, name: plan.name, priceCents: Math.round(plan.price * 100),
        assignedUsers: assigned.length,
        paidAssignedUsers: assigned.filter((user) => paidUsers.has(user.id)).length,
        purchasingUsers: new Set(planRows.map((row) => row.user_id)).size,
        receiptCount: planRows.length,
        receivedCents: planRows.reduce((sum, row) => sum + row.amount_cents, 0)
      };
    });
    const userMap = new Map(users.map((user) => [user.id, user]));
    return {
      currency: "CNY", plans,
      totals: {
        customers: users.length, paidCustomers: paidUsers.size,
        unrecordedCustomers: users.length - paidUsers.size,
        receiptCount: valid.length,
        receivedCents: valid.reduce((sum, row) => sum + row.amount_cents, 0)
      },
      receipts: rows.map((row) => ({ ...row,
        customerCode: userMap.get(row.user_id)?.guest_id || userMap.get(row.user_id)?.experience_code || row.user_id,
        customerEmail: userMap.get(row.user_id)?.email || ""
      }))
    };
  },
  record(adminId, input) {
    customer(input.userId);
    const existing = receipts.find(input.requestId);
    if (existing) {
      // 相同请求重试不重复计收入；同一编号不能用于不同收款内容。
      if (existing.user_id !== input.userId || existing.plan_key !== input.planKey || existing.amount_cents !== input.amountCents || existing.received_date !== input.receivedDate || existing.note !== input.note || existing.created_by !== adminId) {
        throw Object.assign(new Error("请求编号已用于另一笔收款，请刷新后重试"), { status: 409 });
      }
      return existing;
    }
    const plan = getPlan(input.planKey);
    return receipts.create({
      id: input.requestId, userId: input.userId, planKey: input.planKey,
      planName: plan.name, listPriceCents: Math.round(plan.price * 100),
      amountCents: input.amountCents, receivedDate: input.receivedDate, note: input.note,
      adminId, createdAt: new Date().toISOString()
    });
  },
  void(adminId, receiptId) {
    if (!receipts.find(receiptId)) throw Object.assign(new Error("收款记录不存在"), { status: 404 });
    return receipts.void(receiptId, adminId);
  }
};

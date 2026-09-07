import { professionalService } from "./professionalService.js";
import { professionalRepository } from "../repositories/professionalRepository.js";

const HIGH_MATCH_THRESHOLD = 80;

// 本地日期：提醒判定按用户本机时区，不用 UTC（修复旧版早 8 点错位）。
function localDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function plusLocalDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

// 客户国家假日表（内置常见市场，管理员后续可维护）。
// match: 客户台账国家字段的包含匹配（小写）。
const COUNTRY_HOLIDAYS = [
  { country: "美国", match: ["united states", "usa", "u.s", "美国"], name: "劳动节 Labor Day", date: "2026-09-07", days: 1,
    advice: ["客户回复延迟 1–3 天，报价与样品确认安排在节前", "尾程物流节内放缓，交期答复预留缓冲", "节后首日是跟进黄金点"] },
  { country: "英国", match: ["united kingdom", "uk", "britain", "英国"], name: "圣诞及节礼日", date: "2026-12-25", days: 2,
    advice: ["报价 / 签单 / 催款提前到放假前完成", "在途订单交期做好预期管理", "放假前是催单、发货、节日营销的黄金窗口"] },
  { country: "德国", match: ["germany", "deutschland", "德国"], name: "德国统一日", date: "2026-10-03", days: 1,
    advice: ["订单与交期确认放在节前，避免节内催单", "假期多为邮件自动回复，节后 1–2 天再集中触达"] },
  { country: "阿联酋", match: ["united arab emirates", "uae", "阿联酋", "迪拜"], name: "阿联酋国庆日", date: "2026-12-02", days: 2,
    advice: ["清关与港口作业可能延迟，在途订单提前沟通", "节日问候营销合适，注意文化表达边界"] },
  { country: "印度", match: ["india", "印度"], name: "排灯节 Diwali", date: "2026-11-08", days: 5,
    advice: ["节前 2 周是备货与决策高峰，报价与订单确认赶在节前", "节日期间适合祝福邮件，避免催款内容"] }
];

function daysUntil(dateStr) {
  return Math.round((new Date(`${dateStr}T00:00:00`) - new Date(`${localDate()}T00:00:00`)) / 86400000);
}

function matchCountry(country) {
  const value = String(country || "").toLowerCase();
  return COUNTRY_HOLIDAYS.find((item) => item.match.some((token) => value.includes(token)));
}

export const workbenchService = {
  summary(auth) {
    const allCustomers = professionalService.listCustomers(auth);
    const customers = allCustomers.filter(item => !item.isDemo);
    const realIds = new Set(customers.map(item => item.id));
    const followups = professionalService.listFollowups(auth).filter(item => realIds.has(item.customerId));
    const drafts = professionalService.listDrafts(auth).filter(item => realIds.has(item.customerId));
    const today = localDate();
    const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    const monthStart = new Date(dayStart); monthStart.setDate(1);
    const tomorrow = plusLocalDays(1);
    const pending = followups.filter((item) => item.status === "pending" && item.dueDate);
    const overdue = pending.filter((item) => item.dueDate < today);
    const dueToday = pending.filter((item) => item.dueDate === today);
    const dueTomorrow = pending.filter((item) => item.dueDate === tomorrow);
    const pendingDrafts = drafts.filter((item) => item.status !== "sent_locked");
    return {
      generatedAt: new Date().toISOString(),
      today: today,
      usage: {
        customsThisMonth: professionalRepository.countCustomsRecordsSince(auth.id, monthStart.toISOString()),
        sentToday: professionalRepository.countSentSince(auth.id, dayStart.toISOString())
      },
      customers: {
        total: customers.length,
        historicalSamples: allCustomers.length - customers.length,
        highMatch: customers.filter((item) => Number(item.fitScore) >= HIGH_MATCH_THRESHOLD).length,
        contactable: customers.filter((item) => item.contactEmail).length,
        top: customers.slice(0, 5)
      },
      todayFollowups: {
        count: overdue.length + dueToday.length,
        overdueCount: overdue.length,
        items: [...overdue, ...dueToday].slice(0, 5),
        tomorrow: { count: dueTomorrow.length, items: dueTomorrow.slice(0, 3) }
      },
      drafts: {
        pending: pendingDrafts.length,
        sent: drafts.length - pendingDrafts.length,
        items: pendingDrafts.slice(0, 5)
      },
      holidayWindow: this.holidayWindow(customers)
    };
  },

  // 假日引擎：按客户台账国家分布，找 14 天行动窗口内的最近假日，供氛围条与"今日待跟进"生成节日任务。
  holidayWindow(customers) {
    const byCountry = new Map();
    for (const customer of customers) {
      const holiday = matchCountry(customer.country);
      if (!holiday) continue;
      const entry = byCountry.get(holiday.name) || { holiday, companies: [] };
      entry.companies.push(customer.company);
      byCountry.set(holiday.name, entry);
    }
    const candidates = [...byCountry.values()]
      .map((entry) => ({ ...entry.holiday, companies: entry.companies.slice(0, 5), customerCount: entry.companies.length, daysUntil: daysUntil(entry.holiday.date) }))
      .filter((entry) => entry.daysUntil >= 0 && entry.daysUntil <= 14)
      .sort((a, b) => a.daysUntil - b.daysUntil);
    return candidates[0] || null;
  }
};

import { db } from "../db.js";

// 保留历史样例，但不能将样例再计入真实客户或用于真实发送。
export function isDemoCustomer(row) {
  try {
    if (/(^|\.)example\.(com|net|org)$/i.test(new URL(row.website).hostname)) return true;
  } catch { /* 手工录入客户可能尚无官网。 */ }
  if (!row.customer_code) return false;
  return Boolean(db.prepare(`
    SELECT 1 FROM leads l JOIN tasks t ON t.id=l.task_id
    WHERE l.customer_code=? AND t.user_id=? AND t.execution_mode<>'agent' LIMIT 1
  `).get(row.customer_code, row.user_id));
}

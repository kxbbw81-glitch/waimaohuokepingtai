import { randomUUID } from "node:crypto";
import { db } from "../db.js";

export const licenseRepository = {
  listCustomers() {
    return db.prepare(`SELECT c.*,
      (SELECT COUNT(*) FROM license_issuances i WHERE i.customer_id=c.id) AS issuance_count,
      (SELECT i.plan_key FROM license_issuances i WHERE i.customer_id=c.id ORDER BY i.created_at DESC LIMIT 1) AS latest_plan,
      (SELECT i.expires_at FROM license_issuances i WHERE i.customer_id=c.id ORDER BY i.created_at DESC LIMIT 1) AS latest_expires_at
      FROM license_customers c ORDER BY c.created_at DESC`).all();
  },
  findCustomer(id) {
    return db.prepare("SELECT * FROM license_customers WHERE id=?").get(id);
  },
  createCustomer(adminId, input) {
    const now = new Date().toISOString();
    const customer = {
      id: `lc_${randomUUID()}`,
      customerCode: input.customerCode,
      name: input.name,
      email: input.email,
      phone: input.phone || "",
      note: input.note || "",
      createdAt: now
    };
    db.prepare(`INSERT INTO license_customers
      (id,customer_code,name,email,phone,note,status,created_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,'active',?,?,?)`)
      .run(customer.id, customer.customerCode, customer.name, customer.email, customer.phone, customer.note, adminId, now, now);
    return this.findCustomer(customer.id);
  },
  createIssuance(adminId, customerId, document, activationCode) {
    const payload = document.payload;
    const rowId = `li_${randomUUID()}`;
    db.prepare(`INSERT INTO license_issuances
      (id,customer_id,license_id,plan_key,machine_code,issued_at,not_before,expires_at,license_json,activation_code,created_by,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(rowId, customerId, payload.licenseId, payload.plan, payload.machineCode, payload.issuedAt, payload.notBefore,
        payload.expiresAt, JSON.stringify(document), activationCode, adminId, new Date().toISOString());
    return db.prepare("SELECT * FROM license_issuances WHERE id=?").get(rowId);
  },
  listIssuances(customerId = "") {
    return customerId
      ? db.prepare("SELECT * FROM license_issuances WHERE customer_id=? ORDER BY created_at DESC").all(customerId)
      : db.prepare("SELECT * FROM license_issuances ORDER BY created_at DESC").all();
  },
  activation(payload, result, detail = "") {
    const field = value => typeof value === "string" ? value.slice(0, 160) : "unknown";
    db.prepare(`INSERT INTO license_activation_events
      (id,license_id,customer_code,machine_code,result,detail,created_at) VALUES (?,?,?,?,?,?,?)`)
      .run(`la_${randomUUID()}`, field(payload?.licenseId), field(payload?.customerCode),
        field(payload?.machineCode), field(result), String(detail).slice(0, 400), new Date().toISOString());
  }
};

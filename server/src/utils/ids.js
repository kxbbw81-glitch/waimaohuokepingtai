import crypto from "node:crypto";

export function id(prefix) {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

export function experienceCode() {
  return `TR-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

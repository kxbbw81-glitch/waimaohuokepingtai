import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.resolve(__dirname, "../db/app.sqlite");
const schemaPath = path.resolve(__dirname, "../db/schema.sql");

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON;");

export function initDatabase() {
  const schema = fs.readFileSync(schemaPath, "utf8");
  db.exec(schema);
  const migrations = [
    "ALTER TABLE tasks ADD COLUMN customer_type TEXT NOT NULL DEFAULT '进口商 / 分销商'",
    "ALTER TABLE tasks ADD COLUMN target_count INTEGER NOT NULL DEFAULT 20",
    "ALTER TABLE tasks ADD COLUMN research_mode TEXT NOT NULL DEFAULT 'standard'",
    "ALTER TABLE tasks ADD COLUMN exclude_conditions TEXT"
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch (error) {
      if (!String(error.message).includes("duplicate column name")) throw error;
    }
  }
}

if (process.argv.includes("--init")) {
  initDatabase();
  console.log(`SQLite initialized at ${dbPath}`);
}

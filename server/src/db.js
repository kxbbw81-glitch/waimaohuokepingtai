import { DatabaseSync } from "node:sqlite";
import { randomInt } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DATABASE_PATH || path.resolve(__dirname, "../db/app.sqlite");
const schemaPath = path.resolve(__dirname, "../db/schema.sql");
const projectRoot = path.resolve(__dirname, "../..");
const acquisitionSkillsDir = process.env.ACQUISITION_SKILLS_DIR
  ? path.resolve(process.env.ACQUISITION_SKILLS_DIR)
  : path.resolve(projectRoot, "acquisition-skills");

export const db = new DatabaseSync(dbPath);
db.exec("PRAGMA foreign_keys = ON;");

// 内置 skill 的套餐分级兜底：旧目录的 SKILL.md 没有 min_plan 字段时按此映射。
const builtinSkillMinPlan = {
  "websearch-buyer-research": "explorer",
  "customs-importer-screening": "growth",
  "social-media-sourcing": "growth",
  "multilingual-buyer-search": "conversion",
  "batch-acquisition": "conversion",
  "similar-customer-recommend": "conversion"
};

// V5 套餐只对外提供 6 套获客 skill；旧深度核验已并入 deep_research 能力，不再作为获客 skill 出现在列表。
const deprecatedSkillAgentKeys = new Set(["deep-contact-verification"]);

export function initDatabase() {
  const schema = fs.readFileSync(schemaPath, "utf8");
  db.exec(schema);
  const migrations = [
    "ALTER TABLE users ADD COLUMN access_mode TEXT NOT NULL DEFAULT 'trial'",
    "ALTER TABLE tasks ADD COLUMN execution_mode TEXT NOT NULL DEFAULT 'legacy_demo'",
    "ALTER TABLE tasks ADD COLUMN current_group INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE tasks ADD COLUMN group_verified_count INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE email_drafts ADD COLUMN revision INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE outreach_items ADD COLUMN parent_revision INTEGER",
    "ALTER TABLE customer_accounts ADD COLUMN email_opt_out INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE tasks ADD COLUMN customer_type TEXT NOT NULL DEFAULT '进口商 / 分销商'",
    "ALTER TABLE tasks ADD COLUMN target_count INTEGER NOT NULL DEFAULT 20",
    "ALTER TABLE tasks ADD COLUMN research_mode TEXT NOT NULL DEFAULT 'standard'",
    "ALTER TABLE tasks ADD COLUMN acquisition_skill_id TEXT",
    "ALTER TABLE tasks ADD COLUMN acquisition_skill_name TEXT",
    "ALTER TABLE tasks ADD COLUMN exclude_conditions TEXT",
    "ALTER TABLE acquisition_skills ADD COLUMN source_path TEXT",
    "ALTER TABLE acquisition_skills ADD COLUMN source_type TEXT NOT NULL DEFAULT 'local_folder'",
    "ALTER TABLE acquisition_skills ADD COLUMN match_reason TEXT",
    "ALTER TABLE acquisition_skills ADD COLUMN imported_at TEXT",
    "ALTER TABLE users ADD COLUMN plan TEXT NOT NULL DEFAULT 'explorer'",
    "ALTER TABLE users ADD COLUMN plan_updated_at TEXT",
    "ALTER TABLE acquisition_skills ADD COLUMN min_plan TEXT NOT NULL DEFAULT 'explorer'",
    "ALTER TABLE ai_provider_settings ADD COLUMN api_key TEXT",
    "ALTER TABLE ai_provider_settings ADD COLUMN feishu_app_token TEXT",
    "ALTER TABLE ai_provider_settings ADD COLUMN feishu_table_id TEXT",
    "ALTER TABLE ai_provider_settings ADD COLUMN feishu_access_token TEXT",
    "ALTER TABLE ai_provider_settings ADD COLUMN feishu_token_status TEXT NOT NULL DEFAULT 'not_configured'",
    "ALTER TABLE ai_provider_settings ADD COLUMN feishu_last_sync_at TEXT",
    "ALTER TABLE mailboxes ADD COLUMN smtp_user TEXT",
    "ALTER TABLE mailboxes ADD COLUMN smtp_pass TEXT",
    "ALTER TABLE mailboxes ADD COLUMN smtp_secure INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE leads ADD COLUMN customer_code TEXT",
    "ALTER TABLE customer_accounts ADD COLUMN customer_code TEXT",
    "ALTER TABLE customer_accounts ADD COLUMN contact_name TEXT",
    "ALTER TABLE customer_accounts ADD COLUMN contact_phone TEXT",
    "ALTER TABLE customer_accounts ADD COLUMN notes TEXT",
    "ALTER TABLE products ADD COLUMN product_code TEXT",
    "ALTER TABLE products ADD COLUMN price REAL",
    "ALTER TABLE products ADD COLUMN supply_price REAL",
    "ALTER TABLE products ADD COLUMN moq TEXT",
    "ALTER TABLE products ADD COLUMN delivery_days INTEGER",
    "ALTER TABLE products ADD COLUMN certifications TEXT",
    "ALTER TABLE products ADD COLUMN image_url TEXT",
    "ALTER TABLE products ADD COLUMN remarks TEXT",
    "ALTER TABLE users ADD COLUMN guest_id TEXT",
    "ALTER TABLE users ADD COLUMN account_type TEXT NOT NULL DEFAULT 'guest'",
    "ALTER TABLE users ADD COLUMN license_subject TEXT",
    "ALTER TABLE users ADD COLUMN password_changed_at TEXT"
  ];
  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch (error) {
      if (!String(error.message).includes("duplicate column name")) throw error;
    }
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_tasks_acquisition_skill_id ON tasks(acquisition_skill_id)");
  db.exec(`CREATE TABLE IF NOT EXISTS access_grants (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), admin_id TEXT NOT NULL REFERENCES users(id),
    access_mode TEXT NOT NULL CHECK(access_mode IN ('trial','licensed')), note TEXT NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS send_approvals (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), draft_id TEXT NOT NULL REFERENCES email_drafts(id),
    mailbox_id TEXT NOT NULL REFERENCES mailboxes(id), snapshot TEXT NOT NULL, evidence_url TEXT NOT NULL,
    created_at TEXT NOT NULL, expires_at TEXT NOT NULL, consumed INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS license_customers (
    id TEXT PRIMARY KEY, customer_code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'active',
    created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS license_issuances (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES license_customers(id), license_id TEXT UNIQUE NOT NULL,
    plan_key TEXT NOT NULL, machine_code TEXT NOT NULL, issued_at TEXT NOT NULL, not_before TEXT NOT NULL,
    expires_at TEXT, license_json TEXT NOT NULL, activation_code TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS license_activation_events (
    id TEXT PRIMARY KEY, license_id TEXT NOT NULL, customer_code TEXT NOT NULL, machine_code TEXT NOT NULL,
    result TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, actor_role TEXT NOT NULL, action TEXT NOT NULL,
    target_type TEXT NOT NULL DEFAULT '', target_id TEXT NOT NULL DEFAULT '', method TEXT NOT NULL,
    path TEXT NOT NULL, status_code INTEGER NOT NULL, ip_address TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '', detail_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_license_customers_created ON license_customers(created_at);
  CREATE INDEX IF NOT EXISTS idx_license_issuances_customer ON license_issuances(customer_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at);`);
  db.prepare("UPDATE users SET account_type='platform_admin' WHERE role='admin' AND account_type='guest'").run();
  backfillCustomerCodes();
  ensureDefaultSkillFolders();
  syncAcquisitionSkillsFromFolder();
}

// 为历史线索/台账客户补发唯一编码（CUS-XXXXXX），新数据在创建时即生成。
function backfillCustomerCodes() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const used = new Set(
    db.prepare("SELECT customer_code AS code FROM leads WHERE customer_code IS NOT NULL UNION SELECT customer_code AS code FROM customer_accounts WHERE customer_code IS NOT NULL")
      .all().map((row) => row.code)
  );
  const newCode = () => {
    let code;
    do {
      code = "CUS-" + Array.from({ length: 6 }, () => chars[randomInt(chars.length)]).join("");
    } while (used.has(code));
    used.add(code);
    return code;
  };
  const updateLead = db.prepare("UPDATE leads SET customer_code = ? WHERE id = ? AND customer_code IS NULL");
  for (const row of db.prepare("SELECT id FROM leads WHERE customer_code IS NULL").all()) {
    updateLead.run(newCode(), row.id);
  }
  // 台账客户与线索同名 → 认领线索的编码（保持线索→台账可追溯），否则发新码。
  const findOwnedLead = db.prepare(`
    SELECT l.customer_code AS code FROM leads l JOIN tasks t ON t.id=l.task_id
    WHERE t.user_id=? AND lower(trim(l.company))=lower(trim(?)) AND l.customer_code IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM customer_accounts a WHERE a.customer_code=l.customer_code)
    ORDER BY l.created_at DESC LIMIT 1
  `);
  const updateAccount = db.prepare("UPDATE customer_accounts SET customer_code = ? WHERE id = ? AND customer_code IS NULL");
  for (const row of db.prepare("SELECT id, user_id, company FROM customer_accounts WHERE customer_code IS NULL").all()) {
    const adopted = findOwnedLead.get(row.user_id, row.company)?.code;
    updateAccount.run(adopted || newCode(), row.id);
    if (adopted) used.add(adopted);
  }
}

function ensureDefaultSkillFolders() {
  fs.mkdirSync(acquisitionSkillsDir, { recursive: true });
  const defaults = [
    {
      dir: "websearch-buyer-research",
      name: "WebSearch 买家搜索",
      description: "默认公开网页搜索，适合先找企业官网、业务范围和公开联系方式。",
      isDefault: true
    },
    {
      dir: "customs-importer-screening",
      name: "海关数据优先筛选",
      description: "优先使用导入的海关数据聚合进口商，再结合目标产品和市场做匹配。",
      isDefault: false
    },
    {
      dir: "social-media-sourcing",
      name: "社媒获客",
      description: "从公开社交与行业社区线索中发现活跃买家，适合增长版以上用户扩大触达面。",
      isDefault: false,
      minPlan: "growth"
    },
    {
      dir: "multilingual-buyer-search",
      name: "多语言小语种获客",
      description: "按目标市场本地语言检索买家证据，覆盖非英语市场的公开网页线索。",
      isDefault: false,
      minPlan: "conversion"
    },
    {
      dir: "batch-acquisition",
      name: "批量获客",
      description: "面向大批量任务的流水线获客路线，适合转化版的大规模客户开发。",
      isDefault: false,
      minPlan: "conversion"
    },
    {
      dir: "similar-customer-recommend",
      name: "老客户相似推荐",
      description: "基于已有客户画像推荐相似的潜在买家，适合转化版的精准复用。",
      isDefault: false,
      minPlan: "conversion"
    }
  ];
  for (const item of defaults) {
    const skillDir = path.join(acquisitionSkillsDir, item.dir);
    const skillFile = path.join(skillDir, "SKILL.md");
    if (fs.existsSync(skillFile)) continue;
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(skillFile, `---\nname: ${item.name}\ndescription: ${item.description}\nis_default: ${item.isDefault ? "true" : "false"}\nmin_plan: ${item.minPlan || "explorer"}\n---\n\n# ${item.name}\n\n${item.description}\n`, "utf8");
  }
}

export function syncAcquisitionSkillsFromFolder() {
  fs.mkdirSync(acquisitionSkillsDir, { recursive: true });
  const now = new Date().toISOString();
  const directories = fs.readdirSync(acquisitionSkillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  const importedAgentKeys = [];
  const deleteDeprecated = db.prepare("DELETE FROM acquisition_skills WHERE source_type = 'local_folder' AND agent_key = ?");
  const upsert = db.prepare(`
    INSERT INTO acquisition_skills (id, name, agent_key, description, status, is_default, min_plan, source_path, source_type, match_reason, imported_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'active', ?, ?, ?, 'local_folder', ?, ?, ?, ?)
    ON CONFLICT(agent_key) DO UPDATE SET
      name = excluded.name,
      description = excluded.description,
      status = 'active',
      is_default = CASE WHEN acquisition_skills.is_default = 1 OR excluded.is_default = 1 THEN 1 ELSE 0 END,
      min_plan = excluded.min_plan,
      source_path = excluded.source_path,
      source_type = excluded.source_type,
      match_reason = excluded.match_reason,
      imported_at = COALESCE(acquisition_skills.imported_at, excluded.imported_at),
      updated_at = excluded.updated_at
  `);
  for (const dir of directories) {
    if (deprecatedSkillAgentKeys.has(dir)) {
      deleteDeprecated.run(dir);
      continue;
    }
    const skillFile = path.join(acquisitionSkillsDir, dir, "SKILL.md");
    if (!fs.existsSync(skillFile)) continue;
    const meta = parseSkillMarkdown(fs.readFileSync(skillFile, "utf8"), dir);
    importedAgentKeys.push(dir);
    upsert.run(
      `skill_${sanitizeId(dir)}`,
      meta.name,
      dir,
      meta.description,
      meta.isDefault ? 1 : 0,
      builtinSkillMinPlan[dir] || meta.minPlan,
      path.relative(projectRoot, skillFile).replaceAll("\\", "/"),
      "来自平台安装目录 acquisition-skills，只有放入该目录的 skill 才会进入获客列表。",
      now,
      now,
      now
    );
  }
  const localRows = db.prepare("SELECT agent_key FROM acquisition_skills WHERE source_type = 'local_folder'").all();
  const disable = db.prepare("UPDATE acquisition_skills SET status = 'disabled', updated_at = ? WHERE agent_key = ?");
  for (const row of localRows) {
    if (!importedAgentKeys.includes(row.agent_key)) disable.run(now, row.agent_key);
  }
}

function parseSkillMarkdown(markdown, fallbackName) {
  const frontmatter = markdown.match(/^---\s*([\s\S]*?)\s*---/);
  const bodyName = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const name = frontmatter?.[1].match(/^name:\s*(.+)$/m)?.[1]?.trim() || bodyName || fallbackName;
  const description = frontmatter?.[1].match(/^description:\s*(.+)$/m)?.[1]?.trim()
    || markdown.split("\n").find((line) => line.trim() && !line.startsWith("---") && !line.startsWith("#"))?.trim()
    || "本地获客 skill。";
  const isDefault = /is_default:\s*true/i.test(frontmatter?.[1] || "") || /default:\s*true/i.test(frontmatter?.[1] || "");
  const minPlan = frontmatter?.[1].match(/^min_plan:\s*(\S+)$/m)?.[1]?.trim() || "explorer";
  return { name: stripQuotes(name), description: stripQuotes(description), isDefault, minPlan };
}

function stripQuotes(value) {
  return String(value).replace(/^["']|["']$/g, "");
}

function sanitizeId(value) {
  return String(value).replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase();
}

if (process.argv.includes("--init")) {
  initDatabase();
  console.log(`SQLite initialized at ${dbPath}`);
}

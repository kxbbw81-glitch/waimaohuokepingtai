CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  password_hash TEXT,
  role TEXT NOT NULL CHECK(role IN ('guest', 'admin')),
  plan TEXT NOT NULL DEFAULT 'explorer',
  access_mode TEXT NOT NULL DEFAULT 'trial',
  plan_updated_at TEXT,
  experience_code TEXT UNIQUE NOT NULL,
  allowance_total INTEGER NOT NULL DEFAULT 1,
  allowance_used INTEGER NOT NULL DEFAULT 0,
  account_type TEXT NOT NULL DEFAULT 'guest',
  license_subject TEXT,
  password_changed_at TEXT,
  created_at TEXT NOT NULL
);

-- 云端总后台客户档案与签名授权记录。私钥永不写入数据库。
CREATE TABLE IF NOT EXISTS license_customers (
  id TEXT PRIMARY KEY,
  customer_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'disabled')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS license_issuances (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES license_customers(id),
  license_id TEXT UNIQUE NOT NULL,
  plan_key TEXT NOT NULL CHECK(plan_key IN ('explorer', 'growth', 'conversion')),
  machine_code TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  not_before TEXT NOT NULL,
  expires_at TEXT,
  license_json TEXT NOT NULL,
  activation_code TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS license_activation_events (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL,
  customer_code TEXT NOT NULL,
  machine_code TEXT NOT NULL,
  result TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id TEXT NOT NULL DEFAULT '',
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_license_customers_created ON license_customers(created_at);
CREATE INDEX IF NOT EXISTS idx_license_issuances_customer ON license_issuances(customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_logs(created_at);

-- 免密访客体验表：设备指纹绑定 + 额度管理 + 防薅羊毛
CREATE TABLE IF NOT EXISTS guest_trials (
  id TEXT PRIMARY KEY,
  guest_id TEXT UNIQUE NOT NULL,
  device_hash TEXT UNIQUE NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  remaining_quota INTEGER NOT NULL DEFAULT 20,
  total_quota INTEGER NOT NULL DEFAULT 20,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_trials_guest_id ON guest_trials(guest_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_trials_device_hash ON guest_trials(device_hash);
CREATE INDEX IF NOT EXISTS idx_guest_trials_ip ON guest_trials(ip_address, created_at);

-- 管理员人工收款台账：金额以分保存，套餐名称与标价保留登记时快照。
CREATE TABLE IF NOT EXISTS admin_receipts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan_key TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  list_price_cents INTEGER NOT NULL CHECK(list_price_cents >= 0),
  amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
  received_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'recorded' CHECK(status IN ('recorded', 'void')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  voided_by TEXT REFERENCES users(id),
  voided_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_admin_receipts_plan_date ON admin_receipts(plan_key, received_date);
CREATE INDEX IF NOT EXISTS idx_admin_receipts_user ON admin_receipts(user_id);

CREATE TABLE IF NOT EXISTS trial_quota_adjustments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  admin_id TEXT NOT NULL REFERENCES users(id),
  groups_added INTEGER NOT NULL CHECK(groups_added > 0),
  customers_added INTEGER NOT NULL CHECK(customers_added > 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  product TEXT NOT NULL,
  market TEXT NOT NULL,
  customer_type TEXT NOT NULL DEFAULT '进口商 / 分销商',
  target_count INTEGER NOT NULL DEFAULT 20,
  research_mode TEXT NOT NULL DEFAULT 'standard',
  execution_mode TEXT NOT NULL DEFAULT 'legacy_demo',
  acquisition_skill_id TEXT,
  acquisition_skill_name TEXT,
  exclude_conditions TEXT,
  website TEXT,
  notes TEXT,
  status TEXT NOT NULL,
  stage_label TEXT NOT NULL,
  status_text TEXT NOT NULL,
  verified_count INTEGER NOT NULL DEFAULT 0,
  current_group INTEGER NOT NULL DEFAULT 0,
  group_verified_count INTEGER NOT NULL DEFAULT 0,
  candidate_count INTEGER NOT NULL DEFAULT 0,
  queue_position INTEGER,
  current_company TEXT,
  requested_leads INTEGER NOT NULL DEFAULT 20,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS acquisition_skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  agent_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  is_default INTEGER NOT NULL DEFAULT 0,
  min_plan TEXT NOT NULL DEFAULT 'explorer',
  source_path TEXT,
  source_type TEXT NOT NULL DEFAULT 'local_folder',
  match_reason TEXT,
  imported_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  company TEXT NOT NULL,
  customer_code TEXT UNIQUE,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  website TEXT NOT NULL,
  products TEXT NOT NULL,
  fit_score INTEGER NOT NULL,
  confidence_score INTEGER NOT NULL,
  evidence_json TEXT NOT NULL,
  risk_flags_json TEXT NOT NULL,
  personalization_hook TEXT NOT NULL,
  outreach_subject TEXT NOT NULL,
  outreach_body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_leads_task_id ON leads(task_id);
CREATE INDEX IF NOT EXISTS idx_acquisition_skills_status ON acquisition_skills(status);

CREATE TABLE IF NOT EXISTS feature_usage (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  feature TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feature_usage_user_feature ON feature_usage(user_id, feature, created_at);

CREATE TABLE IF NOT EXISTS customer_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customer_accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_customer_logs_customer ON customer_logs(customer_id, created_at);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  product_code TEXT UNIQUE,
  price REAL,
  supply_price REAL,
  moq TEXT,
  delivery_days INTEGER,
  certifications TEXT,
  image_url TEXT,
  remarks TEXT,
  keywords TEXT NOT NULL,
  category TEXT NOT NULL,
  applications TEXT NOT NULL,
  advantages TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  product_id TEXT,
  target_market TEXT NOT NULL,
  customer_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS customer_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT,
  company TEXT NOT NULL,
  customer_code TEXT UNIQUE,
  contact_name TEXT,
  contact_phone TEXT,
  notes TEXT,
  country TEXT NOT NULL,
  website TEXT,
  contact_email TEXT,
  email_opt_out INTEGER NOT NULL DEFAULT 0,
  grade TEXT NOT NULL DEFAULT 'B',
  stage TEXT NOT NULL DEFAULT '新线索',
  fit_score INTEGER NOT NULL DEFAULT 0,
  confidence_score INTEGER NOT NULL DEFAULT 0,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  risk_flags_json TEXT NOT NULL DEFAULT '[]',
  next_action TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS followups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  due_date TEXT NOT NULL,
  action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customer_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS mailboxes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  label TEXT NOT NULL,
  email TEXT NOT NULL,
  smtp_host TEXT NOT NULL,
  smtp_port INTEGER NOT NULL,
  smtp_user TEXT,
  smtp_pass TEXT,
  smtp_secure INTEGER NOT NULL DEFAULT 0,
  sender_name TEXT,
  is_default INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'mock_connected',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ai_provider_settings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'codex',
  base_url TEXT,
  model TEXT NOT NULL DEFAULT 'codex-local',
  api_key TEXT,
  api_key_status TEXT NOT NULL DEFAULT 'not_configured',
  feishu_app_token TEXT,
  feishu_table_id TEXT,
  feishu_access_token TEXT,
  feishu_token_status TEXT NOT NULL DEFAULT 'not_configured',
  feishu_last_sync_at TEXT,
  temperature REAL NOT NULL DEFAULT 0.3,
  max_tokens INTEGER NOT NULL DEFAULT 4000,
  status TEXT NOT NULL DEFAULT 'mock_connected',
  last_test_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS email_drafts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'first_touch',
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  quality_check_json TEXT NOT NULL DEFAULT '[]',
  revision INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customer_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS outreach_batches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  settings_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outreach_items (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES outreach_batches(id) ON DELETE CASCADE,
  customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
  draft_id TEXT UNIQUE REFERENCES email_drafts(id) ON DELETE SET NULL,
  parent_draft_id TEXT REFERENCES email_drafts(id) ON DELETE SET NULL,
  parent_revision INTEGER,
  day_offset INTEGER NOT NULL DEFAULT 0 CHECK(day_offset IN (0,3,7,14)),
  status TEXT NOT NULL DEFAULT 'queued',
  approved_revision INTEGER,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_outreach_batch_user ON outreach_batches(user_id,created_at);
CREATE INDEX IF NOT EXISTS idx_outreach_items_batch ON outreach_items(batch_id,status);

CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  admin_id TEXT NOT NULL REFERENCES users(id),
  access_mode TEXT NOT NULL CHECK(access_mode IN ('trial', 'licensed')),
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS send_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  draft_id TEXT NOT NULL REFERENCES email_drafts(id),
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id),
  snapshot TEXT NOT NULL,
  evidence_url TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sent_emails (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mailbox_id TEXT NOT NULL,
  draft_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  provider_message_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'sent_mock',
  sent_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (mailbox_id) REFERENCES mailboxes(id) ON DELETE RESTRICT,
  FOREIGN KEY (draft_id) REFERENCES email_drafts(id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customer_accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inbox_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mailbox_id TEXT,
  customer_id TEXT,
  from_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  received_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread',
  translation TEXT,
  analysis_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (mailbox_id) REFERENCES mailboxes(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customer_accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS search_provider_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0,
  api_key TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mailbox_sync_settings (
  mailbox_id TEXT PRIMARY KEY REFERENCES mailboxes(id) ON DELETE CASCADE,
  imap_host TEXT NOT NULL,
  imap_port INTEGER NOT NULL DEFAULT 993,
  imap_user TEXT NOT NULL,
  imap_pass TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0,
  revision INTEGER NOT NULL DEFAULT 1,
  uid_validity TEXT NOT NULL DEFAULT '',
  last_uid INTEGER NOT NULL DEFAULT 0,
  last_sync_at TEXT,
  next_sync_at TEXT,
  error_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'not_tested',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS imap_seen (
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
  uid_validity TEXT NOT NULL,
  uid INTEGER NOT NULL,
  source_hash TEXT,
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY(mailbox_id, uid_validity, uid),
  UNIQUE(mailbox_id, source_hash)
);

CREATE TABLE IF NOT EXISTS customs_imports (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL,
  row_count INTEGER NOT NULL,
  recognized_fields_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'reviewed',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS customs_records (
  id TEXT PRIMARY KEY,
  import_id TEXT NOT NULL,
  importer_name TEXT NOT NULL,
  country TEXT NOT NULL,
  product_name TEXT NOT NULL,
  hs_code TEXT,
  transaction_date TEXT,
  transaction_count INTEGER NOT NULL DEFAULT 1,
  match_score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (import_id) REFERENCES customs_imports(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_products_user_id ON products(user_id);
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_accounts_user_id ON customer_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_customer_accounts_stage ON customer_accounts(stage);
CREATE INDEX IF NOT EXISTS idx_followups_user_due ON followups(user_id, due_date);
CREATE INDEX IF NOT EXISTS idx_ai_provider_settings_user_id ON ai_provider_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_email_drafts_customer_id ON email_drafts(customer_id);
CREATE INDEX IF NOT EXISTS idx_inbox_messages_user_received ON inbox_messages(user_id, received_at);
CREATE INDEX IF NOT EXISTS idx_customs_records_import_id ON customs_records(import_id);

-- 访客额度以客户名额为单位，任务创建成功时占用。
CREATE TABLE IF NOT EXISTS guest_trials (
  id TEXT PRIMARY KEY,
  guest_id TEXT UNIQUE NOT NULL,
  device_hash TEXT UNIQUE NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  remaining_quota INTEGER NOT NULL DEFAULT 20,
  total_quota INTEGER NOT NULL DEFAULT 20,
  is_blocked INTEGER NOT NULL DEFAULT 0,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_guest_trials_ip ON guest_trials(ip_address, created_at);

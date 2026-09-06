import { db } from "./src/db.js";

db.exec(`CREATE TABLE IF NOT EXISTS guest_trials (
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
)`);
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_trials_guest_id ON guest_trials(guest_id)");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_guest_trials_device_hash ON guest_trials(device_hash)");
db.exec("CREATE INDEX IF NOT EXISTS idx_guest_trials_ip ON guest_trials(ip_address, created_at)");
console.log("guest_trials table created");
process.exit(0);

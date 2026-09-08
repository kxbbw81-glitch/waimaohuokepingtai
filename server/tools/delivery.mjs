import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateKeyPairSync, createPublicKey, randomBytes, createCipheriv, createDecipheriv, scryptSync, createHash, randomUUID } from "node:crypto";
import { parseArgs, parseEnv } from "node:util";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { machineCode } from "../src/services/machineIdentity.js";
import { assertStopped, lockRuntime } from "../src/services/runtimeLock.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { values, positionals } = parseArgs({ allowPositionals: true, options: {
  data: { type: "string" }, output: { type: "string" }, input: { type: "string" },
  "public-key": { type: "string" }, email: { type: "string" }, customer: { type: "string" },
  "new-release": { type: "string" }, confirm: { type: "boolean" }, port: { type: "string" }
} });
const command = positionals[0];
const data = path.resolve(values.data || path.join(root, "customer-data"));
const envFile = path.join(data, "app.env");
const database = path.join(data, "app.sqlite");
function password(name) { const value = process.env[name] || ""; if (value.length < 12 || Buffer.byteLength(value) > 72) throw new Error(`${name} 必须为 12 至 72 字节`); return value; }
function outputPath() { if (!values.output) throw new Error("缺少 --output"); const file = path.resolve(values.output); if (fs.existsSync(file)) throw new Error("输出已存在，拒绝覆盖"); return file; }
function assertCustomerData() {
  if (!fs.existsSync(envFile)) throw new Error("未找到客户安装，请先 install");
  const env = parseEnv(fs.readFileSync(envFile, "utf8"));
  if (env.DEPLOYMENT_MODE !== "customer") throw new Error("交付工具只处理独立客户安装，不能操作云端数据库");
  return env;
}
function runtimeEnv(env = {}) {
  return { ...env, DEPLOYMENT_MODE: "customer", DATABASE_PATH: database, LICENSE_FILE: path.join(data, "license.json"),
    LICENSE_PUBLIC_KEY_PATH: path.join(data, "license-public.pem"), ACQUISITION_SKILLS_DIR: path.join(data, "acquisition-skills"),
    CLIENT_DIST_DIR: path.join(root, "../client/dist"), HOST: "127.0.0.1", PORT: String(values.port || env.PORT || "4000"),
    JWT_SECRET: env.JWT_SECRET || randomBytes(48).toString("hex") };
}
function writeEnv(env) {
  fs.writeFileSync(envFile, Object.entries(env).map(([key, value]) => `${key}=${JSON.stringify(String(value).replaceAll("\\", "/"))}`).join("\n") + "\n", { mode: 0o600 });
}
function localAudit(db, action) {
  db.prepare("INSERT INTO admin_audit_logs (id,actor_id,actor_role,action,method,path,status_code,created_at) VALUES (?,?,?,?,?,?,?,?)")
    .run(randomUUID(), "local-operator", "customer_admin", action, "CLI", command, 200, new Date().toISOString());
}
function allFiles(dir, prefix = "") {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.isSymbolicLink()) throw new Error("交付数据中不允许符号链接");
    const relative = prefix + entry.name;
    return entry.isDirectory() ? allFiles(path.join(dir, entry.name), relative + "/") : [{ name: relative, content: fs.readFileSync(path.join(dir, entry.name)).toString("base64") }];
  });
}
function writeBackup(file) {
  const pass = password("BACKUP_PASSWORD");
  assertCustomerData();
  const snapshot = path.join(data, `.snapshot-${randomUUID()}.sqlite`);
  const db = new DatabaseSync(database); db.exec("PRAGMA busy_timeout=5000");
  try {
    // VACUUM INTO 生成一致性 SQLite 快照，不直接复制可能带 WAL 的活动数据库。
    db.prepare("VACUUM INTO ?").run(snapshot);
    const files = [{ name: "app.sqlite", content: fs.readFileSync(snapshot).toString("base64") }];
    for (const name of ["license.json", "license-public.pem"]) if (fs.existsSync(path.join(data, name))) files.push({ name, content: fs.readFileSync(path.join(data, name)).toString("base64") });
    files.push(...allFiles(path.join(data, "acquisition-skills"), "acquisition-skills/"));
    const plain = Buffer.from(JSON.stringify({ version: 1, createdAt: new Date().toISOString(), files }));
    if (plain.length > 256 * 1024 * 1024) throw new Error("备份超过 256MB，请使用受控数据库运维方案");
    const salt = randomBytes(16), iv = randomBytes(12), key = scryptSync(pass, salt, 32);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(plain), cipher.final()]);
    fs.writeFileSync(file, Buffer.concat([Buffer.from("TRDBK001"), salt, iv, cipher.getAuthTag(), body]), { flag: "wx", mode: 0o600 });
    localAudit(db, "backup_created");
  } finally { db.close(); if (fs.existsSync(snapshot)) fs.unlinkSync(snapshot); }
}
function readBackup() {
  if (!values.input) throw new Error("缺少 --input");
  if (fs.statSync(values.input).size > 256 * 1024 * 1024 + 52) throw new Error("备份超过大小限制");
  const buffer = fs.readFileSync(values.input);
  if (buffer.subarray(0, 8).toString() !== "TRDBK001") throw new Error("不支持的备份格式");
  const decipher = createDecipheriv("aes-256-gcm", scryptSync(password("BACKUP_PASSWORD"), buffer.subarray(8, 24), 32), buffer.subarray(24, 36));
  decipher.setAuthTag(buffer.subarray(36, 52));
  let document;
  try { document = JSON.parse(Buffer.concat([decipher.update(buffer.subarray(52)), decipher.final()]).toString()); }
  catch { throw new Error("备份密码错误或文件已被修改"); }
  if (document.version !== 1 || !Array.isArray(document.files)) throw new Error("备份版本不支持");
  const names = new Set();
  for (const file of document.files) {
    if (typeof file.name !== "string" || typeof file.content !== "string" || names.has(file.name)) throw new Error("备份条目无效");
    if (!["app.sqlite", "license.json", "license-public.pem"].includes(file.name) && !/^acquisition-skills\/[a-zA-Z0-9_./\-\u4e00-\u9fff]+$/.test(file.name)) throw new Error("备份包含不允许的路径");
    if (file.name.split("/").includes("..") || file.name.includes(":")) throw new Error("备份路径越界");
    names.add(file.name);
  }
  if (!names.has("app.sqlite")) throw new Error("备份缺少数据库");
  return document;
}

async function main() {
  if (command === "machine") { console.log(JSON.stringify({ machineCode: machineCode() }, null, 2)); return; }
  if (command === "keygen") {
    const dir = outputPath(); fs.mkdirSync(dir, { recursive: true });
    const keys = generateKeyPairSync("ed25519", { publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
    fs.writeFileSync(path.join(dir, "license-private.pem"), keys.privateKey, { mode: 0o600, flag: "wx" });
    fs.writeFileSync(path.join(dir, "license-public.pem"), keys.publicKey, { mode: 0o644, flag: "wx" });
    console.log("签名密钥已生成；私钥仅保留在平台方，不得放入客户安装包。"); return;
  }
  if (command === "install") {
    if (fs.existsSync(envFile) || fs.existsSync(database)) throw new Error("安装目录已有数据，拒绝覆盖");
    const email = z.string().email().parse(values.email), subject = z.string().regex(/^LIC-[A-Z0-9-]+$/).parse(values.customer);
    const pass = password("CUSTOMER_PASSWORD");
    const publicKey = fs.readFileSync(values["public-key"], "utf8");
    if (createPublicKey(publicKey).asymmetricKeyType !== "ed25519" || publicKey.includes("PRIVATE KEY")) throw new Error("只接受 Ed25519 公钥");
    const env = runtimeEnv();
    if (!/^\d+$/.test(env.PORT) || Number(env.PORT) < 1024 || Number(env.PORT) > 65535) throw new Error("端口必须为 1024 至 65535");
    fs.mkdirSync(data, { recursive: true });
    fs.writeFileSync(path.join(data, "license-public.pem"), publicKey, { flag: "wx" });
    for (const file of allFiles(path.join(root, "../acquisition-skills"))) {
      const target = path.join(data, "acquisition-skills", file.name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, Buffer.from(file.content, "base64"), { flag: "wx" });
    }
    Object.assign(process.env, env);
    const { db, initDatabase } = await import("../src/db.js"); initDatabase();
    db.prepare(`INSERT INTO users (id,email,password_hash,role,plan,access_mode,account_type,license_subject,experience_code,allowance_total,allowance_used,created_at)
      VALUES (?,?,?,'guest','explorer','trial','customer_admin',?,?,0,0,?)`).run(randomUUID(), email.toLowerCase(), await bcrypt.hash(pass, 12), subject, `CUSTOMER-${randomUUID()}`, new Date().toISOString());
    localAudit(db, "customer_install"); db.close(); writeEnv(env);
    console.log(JSON.stringify({ installed: true, dataDir: data, email, customerCode: subject, machineCode: machineCode(), next: "向平台方提供机器码，登录后导入签名授权" }, null, 2)); return;
  }
  if (command === "package") {
    const { default: AdmZip } = await import("adm-zip");
    const publicKey = fs.readFileSync(values["public-key"], "utf8");
    if (publicKey.includes("PRIVATE KEY") || createPublicKey(publicKey).asymmetricKeyType !== "ed25519") throw new Error("公钥无效");
    const zip = new AdmZip();
    // 白名单打包，排除私钥、环境文件、数据库、node_modules 和运行状态。
    for (const name of ["src", "tools"]) zip.addLocalFolder(path.join(root, name), `server/${name}`);
    for (const name of ["package.json", "package-lock.json"]) zip.addLocalFile(path.join(root, name), "server");
    zip.addLocalFile(path.join(root, "db/schema.sql"), "server/db");
    zip.addLocalFolder(path.join(root, "../client/dist"), "client/dist");
    zip.addLocalFolder(path.join(root, "../acquisition-skills"), "acquisition-skills");
    zip.addFile("license-public.pem", Buffer.from(publicKey));
    zip.addFile("server/customer-runtime.json", Buffer.from(JSON.stringify({ deploymentMode: "customer", format: 1 })));
    zip.addLocalFile(path.join(root, "../docs/商业交付与离线授权.md"));
    const file = outputPath(); fs.writeFileSync(file, zip.toBuffer(), { flag: "wx" });
    console.log(JSON.stringify({ package: file, sha256: createHash("sha256").update(fs.readFileSync(file)).digest("hex") })); return;
  }
  const env = runtimeEnv(assertCustomerData());
  Object.assign(process.env, env);
  // 客户运行态永不继承签发端私钥设置。
  delete process.env.LICENSE_SIGNING_PRIVATE_KEY; delete process.env.LICENSE_SIGNING_PRIVATE_KEY_PATH;
  delete process.env.LICENSE_PUBLIC_KEY;
  if (command === "start") { await import("../src/index.js"); return; }
  if (command === "backup" || command === "migrate-export") { const file = outputPath(); writeBackup(file); console.log(`加密备份已生成：${file}`); return; }
  if (command === "restore") {
    if (!values.confirm) throw new Error("恢复会替换本机客户数据库，须显式 --confirm；工具先生成恢复前加密备份");
    assertStopped(data); const document = readBackup();
    lockRuntime(data);
    const before = path.join(data, `before-restore-${Date.now()}.tradebackup`); writeBackup(before);
    const scratch = path.join(data, `.restore-${randomUUID()}.sqlite`);
    fs.writeFileSync(scratch, Buffer.from(document.files.find(file => file.name === "app.sqlite").content, "base64"));
    const probe = new DatabaseSync(scratch);
    try { if (probe.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw new Error("备份数据库完整性检查失败"); }
    finally { probe.close(); }
    const existing = new DatabaseSync(database); existing.exec("PRAGMA wal_checkpoint(TRUNCATE)"); existing.close();
    fs.renameSync(scratch, database);
    // 保留安装时信任的公钥，不让备份改变授权签名信任根。
    for (const file of document.files.filter(file => file.name !== "app.sqlite" && file.name !== "license-public.pem")) {
      const target = path.resolve(data, file.name);
      if (!target.startsWith(data + path.sep)) throw new Error("恢复目标越界");
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, Buffer.from(file.content, "base64"), { mode: 0o600 });
    }
    env.JWT_SECRET = randomBytes(48).toString("hex"); writeEnv(env);
    const { db, initDatabase } = await import("../src/db.js"); initDatabase(); localAudit(db, "restore_completed"); db.close();
    console.log(`恢复完成，旧登录已失效。恢复前备份：${before}。换机后必须按新机器码重新签发授权。`); return;
  }
  if (command === "reset-password") {
    assertStopped(data); lockRuntime(data); const pass = password("CUSTOMER_PASSWORD");
    const db = new DatabaseSync(database);
    const count = db.prepare("UPDATE users SET password_hash=?,password_changed_at=? WHERE account_type='customer_admin'").run(await bcrypt.hash(pass, 12), new Date().toISOString()).changes;
    localAudit(db, "local_password_reset"); db.close(); console.log(`已重置 ${count} 个本机客户管理员密码，旧登录已失效`); return;
  }
  if (command === "upgrade") {
    assertStopped(data); if (!values["new-release"]) throw new Error("缺少 --new-release（解压后的新版本根目录）");
    const release = path.resolve(values["new-release"]), script = path.join(release, "server/src/db.js");
    for (const file of [script, path.join(release, "server/tools/delivery.mjs"), path.join(release, "client/dist/index.html")]) if (!fs.existsSync(file)) throw new Error("新版本不完整");
    lockRuntime(data);
    const before = path.join(data, `before-upgrade-${Date.now()}.tradebackup`); writeBackup(before);
    const result = spawnSync(process.execPath, [script, "--init"], { env: process.env, stdio: "inherit", windowsHide: true });
    if (result.status !== 0) throw new Error(`升级迁移失败，请用原版本工具恢复 ${before}，不要启动新版本`);
    const db = new DatabaseSync(database); localAudit(db, "upgrade_schema_completed"); db.close();
    console.log(`升级迁移完成；旧程序保留。使用新版本 server/tools/delivery.mjs start --data "${data}" 启动。备份：${before}`); return;
  }
  throw new Error("支持命令：machine / keygen / package / install / start / backup / restore / migrate-export / upgrade / reset-password");
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

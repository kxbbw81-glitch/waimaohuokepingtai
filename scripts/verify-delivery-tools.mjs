import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import net from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(new URL("../server/package.json", import.meta.url));
const AdmZip = require("adm-zip");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "trade-delivery-check-"));
const tool = path.resolve("server/tools/delivery.mjs"), data = path.join(temp, "data");
const env = { ...process.env, CUSTOMER_PASSWORD: "Delivery-Test-password-123", BACKUP_PASSWORD: "Delivery-backup-password-456" };
const checks = [];
let child;
function run(args, selectedTool = tool) {
  const result = spawnSync(process.execPath, [selectedTool, ...args], { encoding: "utf8", env, windowsHide: true, timeout: 60000 });
  assert.equal(result.status, 0, result.stderr + result.stdout); return result.stdout;
}
async function stop() {
  if (child && child.exitCode === null) {
    const exited = new Promise(resolve => child.once("exit", resolve)); child.kill(); await exited;
  }
  child = null;
}
try {
  const keys = path.join(temp, "keys");
  run(["keygen", "--output", keys]);
  const archive = path.join(temp, "customer.zip");
  run(["package", "--public-key", path.join(keys, "license-public.pem"), "--output", archive]);
  const zip = new AdmZip(archive), entries = zip.getEntries().map(item => item.entryName);
  assert.ok(entries.includes("client/dist/index.html"));
  assert.ok(entries.includes("license-public.pem"));
  assert.ok(entries.includes("server/customer-runtime.json"));
  assert.ok(!entries.some(name => /private.*\.pem|\.env$|\.sqlite$|node_modules/.test(name)));
  checks.push("白名单打包包含前后端与公钥，不含私钥或运行数据");
  const release = path.join(temp, "release-v5"); zip.extractAllTo(release, false);
  // 测试复用本地已安装依赖，不触发网络安装；交付时使用 npm ci。
  fs.symlinkSync(path.resolve("server/node_modules"), path.join(release, "server/node_modules"), process.platform === "win32" ? "junction" : "dir");
  const packagedTool = path.join(release, "server/tools/delivery.mjs");
  const forced = spawnSync(process.execPath, ["--input-type=module", "-e", `const {licenseService}=await import(${JSON.stringify(pathToFileURL(path.join(release, "server/src/services/licenseService.js")).href)}); console.log(licenseService.deploymentMode());`], {
    env: { ...env, DEPLOYMENT_MODE: "cloud", DATABASE_PATH: ":memory:" }, encoding: "utf8", windowsHide: true
  });
  assert.equal(forced.status, 0, forced.stderr); assert.ok(forced.stdout.includes("customer"));
  checks.push("客户包拒绝通过环境变量切换成平台管理模式");
  const reservation = net.createServer().listen(0, "127.0.0.1"); await new Promise(resolve => reservation.once("listening", resolve));
  const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  run(["install", "--data", data, "--email", "delivery@test.invalid", "--customer", "LIC-DELIVERY", "--public-key", path.join(release, "license-public.pem"), "--port", String(port)], packagedTool);
  checks.push("解压后的客户包可独立安装");
  child = spawn(process.execPath, [packagedTool, "start", "--data", data], { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = ""; child.stdout.on("data", b => { output += b; }); child.stderr.on("data", b => { output += b; });
  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(base + "/api/health")).ok) { ready = true; break; } } catch { /* 等待独立进程监听。 */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(ready, output);
  assert.equal((await fetch(base + "/")).status, 200);
  assert.equal((await (await fetch(base + "/api/auth/bootstrap")).json()).data.deploymentMode, "customer");
  const response = await fetch(base + "/api/auth/customer/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "delivery@test.invalid", password: env.CUSTOMER_PASSWORD }) });
  assert.equal(response.status, 200); const login = await response.json();
  assert.equal(login.data.user.accountType, "customer_admin"); checks.push("真实独立启动提供前端、客户登录及客户模式");
  const backup = path.join(temp, "online.tradebackup"); run(["backup", "--data", data, "--output", backup], packagedTool); checks.push("运行中的 SQLite 可一致性加密备份");
  const blocked = spawnSync(process.execPath, [packagedTool, "restore", "--data", data, "--input", backup, "--confirm"], { env, encoding: "utf8", windowsHide: true });
  assert.notEqual(blocked.status, 0); assert.ok(blocked.stderr.includes("仍在运行")); checks.push("运行中拒绝恢复，避免覆盖活动数据库");
  await stop();
  run(["upgrade", "--data", data, "--new-release", release], packagedTool); checks.push("升级先备份并执行新版本数据库迁移");
  const migration = path.join(temp, "migration.tradebackup"); run(["migrate-export", "--data", data, "--output", migration], packagedTool);
  run(["restore", "--data", data, "--input", migration, "--confirm"], packagedTool); checks.push("迁移导出和离线恢复闭环");
  fs.mkdirSync(".deploy", { recursive: true }); fs.writeFileSync(".deploy/delivery-tools-results.json", JSON.stringify({ passed: checks.length, checks }, null, 2));
  console.log(JSON.stringify({ passed: checks.length, checks }, null, 2));
} finally {
  await stop();
  // 测试目录固定由 mkdtemp 创建，先移除依赖链接，绝不递归进入项目依赖。
  const link = path.join(temp, "release-v5/server/node_modules");
  if (fs.existsSync(link)) fs.unlinkSync(link);
  fs.rmSync(temp, { recursive: true, force: true });
}

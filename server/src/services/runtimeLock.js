import fs from "node:fs";
import path from "node:path";

export function assertStopped(dataDir) {
  const file = path.join(dataDir, ".runtime-lock");
  if (!fs.existsSync(file)) return;
  let pid;
  try { pid = Number(fs.readFileSync(file, "utf8")); } catch { throw new Error("无法读取运行锁，请先关闭平台"); }
  if (!Number.isInteger(pid) || pid <= 0) throw new Error("运行锁异常，请人工核对平台进程");
  try { process.kill(pid, 0); } catch (error) {
    if (error.code === "ESRCH") { fs.unlinkSync(file); return; }
    throw new Error("无法确认平台已停止");
  }
  throw new Error(`平台仍在运行（PID ${pid}），请先关闭后操作`);
}

export function lockRuntime(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  assertStopped(dataDir);
  const file = path.join(dataDir, ".runtime-lock");
  fs.writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
  process.once("exit", () => { try { if (fs.readFileSync(file, "utf8") === String(process.pid)) fs.unlinkSync(file); } catch { /* 已释放 */ } });
}

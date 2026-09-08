import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import { execFileSync } from "node:child_process";

function osMachineId() {
  for (const file of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    try {
      const value = fs.readFileSync(file, "utf8").trim();
      if (value) return value;
    } catch {
      // Windows/macOS 由下方原生系统查询读取稳定标识。
    }
  }
  return "";
}

let cached;
export function machineCode() {
  if (cached) return cached;
  let identity = osMachineId();
  // 固定操作系统标识，不因网络切换或主机名修改而改变，不允许环境变量伪造。
  try {
    if (os.platform() === "win32") identity = execFileSync("reg.exe", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid", "/reg:64"], { encoding: "utf8", windowsHide: true, timeout: 5000 }).match(/MachineGuid\s+REG_SZ\s+(\S+)/i)?.[1];
    if (os.platform() === "darwin") identity = execFileSync("/usr/sbin/ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"], { encoding: "utf8", timeout: 5000 }).match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/)?.[1];
  } catch { /* 无稳定标识时拒绝验证。 */ }
  if (!identity) throw Object.assign(new Error("无法读取稳定机器标识，请检查系统安装"), { status: 503, code: "LICENSE_MACHINE_UNAVAILABLE" });
  const source = `trade-license-v1|${os.platform()}|${identity.toLowerCase()}`;
  const digest = createHash("sha256").update(source).digest("hex").slice(0, 32).toUpperCase();
  cached = `MCH-${digest.match(/.{1,8}/g).join("-")}`;
  return cached;
}

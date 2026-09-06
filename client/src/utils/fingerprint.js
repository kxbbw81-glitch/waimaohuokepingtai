// 设备指纹：基于浏览器/硬件特征生成确定性哈希，同一设备返回相同值。
// MVP 使用 FNV-1a 双哈希（无外部依赖），生产可升级为 FingerprintJS Pro。
export async function getDeviceHash() {
  let cached = localStorage.getItem("device_hash");
  if (cached) return cached;

  // 采集设备特征信号
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.textBaseline = "top";
  ctx.font = "14px 'Arial'";
  ctx.fillStyle = "#f60";
  ctx.fillRect(125, 1, 62, 20);
  ctx.fillStyle = "#069";
  ctx.fillText("shaoyu-ai-trade-fp,<fn>", 2, 15);
  ctx.fillStyle = "rgba(102,204,0,0.7)";
  ctx.fillText("shaoyu-ai-trade-fp,<fn>", 4, 17);

  const signals = [
    canvas.toDataURL(),
    navigator.userAgent,
    `${screen.width}x${screen.height}x${screen.colorDepth}`,
    String(new Date().getTimezoneOffset()),
    navigator.language,
    String(navigator.hardwareConcurrency || 0),
    String(navigator.maxTouchPoints || 0),
    navigator.platform || ""
  ].join("|");

  // FNV-1a 双哈希（确定性：同输入 → 同输出）
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < signals.length; i++) {
    h1 ^= signals.charCodeAt(i);
    h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (h2 ^ signals.charCodeAt(i)) >>> 0;
    h2 = Math.imul(h2, 16777619) >>> 0;
  }
  const hash = (h1.toString(16) + h2.toString(16)).padStart(16, "0");

  localStorage.setItem("device_hash", hash);
  return hash;
}

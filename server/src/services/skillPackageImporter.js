// Skill 包导入：管理员上传 ZIP（内含多个 skill 文件夹），解压到 acquisition-skills/ 并触发同步。
// 安全：仅 admin 可用；防路径穿越；只提取包含 SKILL.md 的文件夹。
import AdmZip from "adm-zip";
import fs from "node:fs";
import path from "node:path";
import { acquisitionSkillsDir } from "../paths.js";

const MAX_ZIP_SIZE = 20 * 1024 * 1024; // 20MB

// 获取受限根目录的绝对路径（带尾部分隔符，防止同层兄弟目录误匹配）
function getRoot() {
  return path.resolve(acquisitionSkillsDir) + path.sep;
}

// 安全校验：解压目标必须在根目录内部（防路径穿越）
function safeResolve(entryName) {
  const resolved = path.resolve(getRoot(), entryName);
  if (!resolved.startsWith(getRoot())) {
    throw Object.assign(new Error(`ZIP 内含非法路径：${entryName}`), { status: 400 });
  }
  return resolved;
}

export function importSkillPackage(input = {}) {
  const buffer = input.fileBase64
    ? Buffer.from(String(input.fileBase64).replace(/^data:.*?;base64,/, ""), "base64")
    : null;
  if (!buffer) throw Object.assign(new Error("请上传 Skill 包 ZIP 文件"), { status: 400 });
  if (buffer.length > MAX_ZIP_SIZE) throw Object.assign(new Error("ZIP 文件超过 20MB 限制"), { status: 400 });

  const zip = new AdmZip(buffer);
  const entries = zip.getEntries();
  if (!entries.length) throw Object.assign(new Error("ZIP 文件为空"), { status: 400 });

  // 第一遍：安全预检所有路径 + 收集含 SKILL.md 的顶层文件夹
  const skillFolders = new Set();
  const safeEntries = [];
  for (const entry of entries) {
    const name = entry.entryName.replace(/\\/g, "/");
    // 跳过 macOS 元数据
    if (name.startsWith("__MACOSX") || name.includes("/__MACOSX") || name.endsWith(".DS_Store")) continue;
    const target = safeResolve(name);
    safeEntries.push({ entry, target, name });

    if (!entry.isDirectory) {
      const parts = name.split("/");
      // 根目录的 SKILL.md 或 XXX/SKILL.md
      if (parts[parts.length - 1].toUpperCase() === "SKILL.MD") {
        if (parts.length >= 2) skillFolders.add(parts[0]);
      }
    }
  }

  if (!skillFolders.size) {
    throw Object.assign(new Error("ZIP 中未找到任何包含 SKILL.md 的 skill 文件夹"), { status: 400 });
  }

  // 第二遍：只提取属于 skill 文件夹的文件
  let extracted = 0;
  for (const { entry, target, name } of safeEntries) {
    const topLevel = name.split("/")[0];
    const isRootSkill = name.toUpperCase() === "SKILL.MD";
    if (!skillFolders.has(topLevel) && !isRootSkill) continue;

    if (entry.isDirectory) {
      fs.mkdirSync(target, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, entry.getData());
      extracted += 1;
    }
  }

  return {
    skillFolders: [...skillFolders].sort(),
    filesExtracted: extracted,
    message: `已解压 ${skillFolders.size} 个 skill 文件夹（${extracted} 个文件），请重新同步目录以入库。`
  };
}

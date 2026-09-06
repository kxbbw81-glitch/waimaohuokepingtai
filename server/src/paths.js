// acquisition-skills 目录的绝对路径（供 skillPackageImporter 使用）
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const acquisitionSkillsDir = path.resolve(__dirname, "../../acquisition-skills");

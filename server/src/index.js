import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDatabase } from "./db.js";
import { router } from "./routes.js";
import { swaggerSpec } from "./swagger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { authService } from "./services/authService.js";
import { startResearchWorker } from "./services/taskService.js";
import { mailSafetyService } from "./services/mailSafetyService.js";
import { startImapWorker } from "./services/imapService.js";
import { lockRuntime } from "./services/runtimeLock.js";
import { licenseService } from "./services/licenseService.js";
import { startOutreachWorker } from "./services/outreachService.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = process.env.CLIENT_DIST_DIR;

if (licenseService.deploymentMode() === "customer" && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error("客户安装必须配置独立的 JWT_SECRET（至少 32 字符），请运行交付安装工具");
}

if (licenseService.deploymentMode() === "customer") lockRuntime(path.dirname(process.env.DATABASE_PATH || path.resolve(__dirname, "../db/app.sqlite")));
initDatabase();
await authService.ensureAdmin();
// 正式启动不向客户工作区写入示例数据。
mailSafetyService.recoverInterruptedSends();
startResearchWorker();
startImapWorker();
startOutreachWorker();

app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({ limit: "12mb" }));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use("/api", router);

if (clientDistDir) {
  const resolvedClientDist = path.resolve(__dirname, clientDistDir);
  // index.html 不缓存：每次发版浏览器立即拿到新入口；带 hash 的 assets 长缓存。
  app.use(express.static(resolvedClientDist, {
    setHeaders(res, filePath) {
      if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      else if (/[/\\]assets[/\\]/.test(filePath)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    }
  }));
  app.get("*", (req, res) => {
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(resolvedClientDist, "index.html"));
  });
}

app.use(errorHandler);

app.listen(port, process.env.HOST || (licenseService.deploymentMode() === "customer" ? "127.0.0.1" : "0.0.0.0"), () => {
  console.log(`API server listening on http://localhost:${port}`);
  console.log(`Swagger UI available at http://localhost:${port}/api-docs`);
});

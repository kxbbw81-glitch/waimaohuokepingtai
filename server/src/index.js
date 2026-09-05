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
import { professionalService } from "./services/professionalService.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = process.env.CLIENT_DIST_DIR;

initDatabase();
const admin = await authService.ensureAdmin();
professionalService.ensureProfessionalWorkspace(admin.id);

app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({ limit: "12mb" }));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use("/api", router);

if (clientDistDir) {
  const resolvedClientDist = path.resolve(__dirname, clientDistDir);
  app.use(express.static(resolvedClientDist));
  app.get("*", (req, res) => {
    res.sendFile(path.join(resolvedClientDist, "index.html"));
  });
}

app.use(errorHandler);

app.listen(port, () => {
  console.log(`API server listening on http://localhost:${port}`);
  console.log(`Swagger UI available at http://localhost:${port}/api-docs`);
});

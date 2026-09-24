import swaggerJSDoc from "swagger-jsdoc";
import { outreachPaths } from "./docs/outreachApi.js";

export const swaggerSpec = swaggerJSDoc({
  definition: {
    openapi: "3.0.3",
    paths: outreachPaths,
    info: {
      title: "AI 外贸开发工作台 Trial Clone API",
      version: "1.0.0"
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" }
      }
    },
    security: [{ bearerAuth: [] }]
  },
  apis: ["./src/routes.js"]
});

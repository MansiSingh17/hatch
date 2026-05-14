import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pool } from "./db/pool.js";
import { authRoutes } from "./routes/auth.js";
import { documentRoutes } from "./routes/documents.js";
import { sharingRoutes } from "./routes/sharing.js";
import { uploadsRoutes } from "./routes/uploads.js";
import { editRequestsRoutes } from "./routes/edit-requests.js";
import { attachWebSocket } from "./ws/handler.js";

async function applySchema() {
  const here = dirname(fileURLToPath(import.meta.url));
  const sqlPath = join(here, "db", "schema.sql");
  const sql = readFileSync(sqlPath, "utf8");
  await pool.query(sql);
  console.log("Schema applied (or already up to date)");
}


const PORT = Number(process.env.PORT ?? 3001);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "http://localhost:5173";

async function main() {
  await applySchema();
  const app = Fastify({ logger: true });

  await app.register(cookie);
  await app.register(cors, {
    origin: CORS_ORIGIN,
    credentials: true,
  });

  app.get("/health", async () => ({ ok: true, time: Date.now() }));

  await app.register(authRoutes);
  await app.register(documentRoutes);
  await app.register(sharingRoutes);
  await app.register(uploadsRoutes);
  await app.register(editRequestsRoutes);
  // In production, CloudFront forwards /api/* without stripping, so register
  // the routes under /api too. Dev uses Vite's proxy which strips /api.
  await app.register(authRoutes, { prefix: "/api" });
  await app.register(documentRoutes, { prefix: "/api" });
  await app.register(sharingRoutes, { prefix: "/api" });
  await app.register(uploadsRoutes, { prefix: "/api" });
  await app.register(editRequestsRoutes, { prefix: "/api" });

  await app.listen({ port: PORT, host: "0.0.0.0" });

  // Attach WS to the underlying HTTP server Fastify already created.
  attachWebSocket(app.server);
  app.log.info(`websocket on ws://localhost:${PORT}/ws`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

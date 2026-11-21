import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { devNull } from "node:os";
import { fileURLToPath } from "node:url";
import { createApp } from "../../../backend/src/app.js";
import { createPool } from "../../../backend/src/db/pool.js";
import { adminPool, databaseUrl } from "./database.js";
import { backendPort } from "./endpoints.js";
import { verifyFixtureToken } from "./identity.js";

const connectionString = databaseUrl();
const admin = adminPool();
try {
  const compatibilitySql = await readFile(new URL("./supabase-compat.sql", import.meta.url), "utf8");
  await admin.query(compatibilitySql);
} finally {
  await admin.end();
}

const migration = fileURLToPath(new URL("../../../backend/src/db/migrate.js", import.meta.url));
execFileSync(process.execPath, [migration], {
  env: {
    SystemRoot: process.env.SystemRoot,
    HEALTHORA_ENV_FILE: devNull,
    DATABASE_URL: connectionString,
    PGSSL_MODE: "disable",
  },
  stdio: "inherit",
});

const pool = createPool({ connectionString, ssl: false, options: "-c role=service_role" });
const app = createApp({ allowedOrigins: [], pool, verifyIdToken: verifyFixtureToken });
const server = createServer((request, response) => {
  if (request.method === "POST" && request.url === "/__e2e/ai/chat") {
    request.resume();
    response.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    response.end(JSON.stringify({ text: "Synthetic wellness response.", sources: [] }));
    return;
  }
  app(request, response);
});

server.listen(backendPort, "127.0.0.1");
await once(server, "listening");
console.info("Isolated E2E API is listening.");

async function shutdown() {
  server.close();
  await once(server, "close");
  await pool.end();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

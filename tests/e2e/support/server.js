import { once } from "node:events";
import { createServer } from "node:http";
import { createApp } from "../../../backend/src/app.js";
import { createPool } from "../../../backend/src/db/pool.js";
import { assertPreparedTestDatabase } from "../../../backend/test/helpers/test-database.js";
import { adminPool, databaseUrl } from "./database.js";
import { backendPort } from "./endpoints.js";
import { verifyFixtureToken } from "./identity.js";

const connectionString = databaseUrl();
const admin = adminPool();
try {
  await assertPreparedTestDatabase(admin);
} finally {
  await admin.end();
}

const pool = createPool({ connectionString, ssl: false, options: "-c role=service_role" });
const app = createApp({
  allowedOrigins: [],
  pool,
  verifyIdToken: verifyFixtureToken,
  generateReply: async () => "Synthetic wellness response.",
});
const server = createServer(app);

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

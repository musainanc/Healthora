import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApp } from "../../backend/src/app.js";
import { createPool } from "../../backend/src/db/pool.js";
import { assertPreparedTestDatabase } from "../../backend/test/helpers/test-database.js";
import { adminPool, databaseUrl } from "../e2e/support/database.js";
import { fixtureToken, verifyFixtureToken } from "../e2e/support/identity.js";
import { runBaseline } from "./run.mjs";

async function seedFixture(admin, uid) {
  const sql = await readFile(new URL("./fixture.sql", import.meta.url), "utf8");
  const client = await admin.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT set_config('healthora.performance_fixture_uid', $1, true)", [uid]);
    await client.query(sql);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  const admin = adminPool();
  const uid = "t06-" + randomUUID().replaceAll("-", "");
  let pool;
  let server;
  let prepared = false;
  try {
    await assertPreparedTestDatabase(admin);
    prepared = true;
    await seedFixture(admin, uid);
    pool = createPool({ connectionString: databaseUrl(), ssl: false, options: "-c role=service_role" });
    server = createServer(createApp({ allowedOrigins: [], pool, verifyIdToken: verifyFixtureToken }));
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    await runBaseline({
      mode: "local", origin: `http://127.0.0.1:${server.address().port}`,
      getToken: () => fixtureToken(uid),
    });
  } finally {
    try {
      if (server?.listening) await new Promise((done) => server.close(done));
      await pool?.end();
      if (prepared) {
        await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN (
          SELECT id FROM public.app_users WHERE firebase_uid = $1
        )`, [uid]);
        await admin.query("DELETE FROM public.app_users WHERE firebase_uid = $1", [uid]);
      }
    } finally {
      await admin.end();
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

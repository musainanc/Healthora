import assert from 'node:assert/strict';
import pg from 'pg';

const setupMarker = 'Healthora disposable integration database v1';

export function localTestConnectionString(connectionString) {
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a disposable PostgreSQL database.');
  assert.ok(URL.canParse(connectionString), 'TEST_DATABASE_URL must be a valid PostgreSQL URL.');
  const database = new URL(connectionString);
  assert.ok(['postgres:', 'postgresql:'].includes(database.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Use a local PostgreSQL test database.');
  assert.ok(!database.search, 'TEST_DATABASE_URL must not contain query parameters.');
  assert.ok(database.username && database.pathname.length > 1, 'Set an explicit test database name and user in TEST_DATABASE_URL.');
  if (database.hostname === 'localhost') database.hostname = '127.0.0.1';
  // Both setup and the tests must ignore the shell's PGPORT when the URL omits a port.
  database.port ||= '5432';
  return database.href;
}

export async function assertPreparedTestDatabase(client) {
  const { rows: [{ marker }] } = await client.query(`
    SELECT pg_catalog.shobj_description(oid, 'pg_database') AS marker
    FROM pg_catalog.pg_database WHERE datname = current_database()
  `);
  assert.ok(marker === setupMarker, 'SQL tests require a disposable database prepared by test:integration:setup.');
}

export async function markPreparedTestDatabase(client, name) {
  const database = pg.escapeIdentifier(name);
  const marker = pg.escapeLiteral(setupMarker);
  await client.query(`COMMENT ON DATABASE ${database} IS ${marker}`);
}

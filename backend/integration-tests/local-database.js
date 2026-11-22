import assert from 'node:assert/strict';
import pg from 'pg';
import { assertPreparedTestDatabase, localTestConnectionString as normalizeUrl } from '../test/helpers/test-database.js';

const preparedUrl = normalizeUrl(process.env.TEST_DATABASE_URL);
const client = new pg.Client({
  connectionString: preparedUrl,
  ssl: false,
  options: '-c search_path=pg_catalog,public',
  connectionTimeoutMillis: 3000,
});

// Preloaded by npm and imported by each standalone SQL suite before it creates fixture data.
try {
  await client.connect();
  await assertPreparedTestDatabase(client);
} finally {
  await client.end();
}

export function localTestConnectionString(connectionString) {
  assert.ok(normalizeUrl(connectionString) === preparedUrl, 'SQL tests must use the verified TEST_DATABASE_URL.');
  return preparedUrl;
}

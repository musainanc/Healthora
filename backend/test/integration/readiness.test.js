import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { test } from 'node:test';
import apiContract from '../../../tests/fixtures/api-contract.json' with { type: 'json' };
import { localTestConnectionString } from '../../integration-tests/local-database.js';
import { createApp } from '../../src/app.js';
import { createPool } from '../../src/db/pool.js';

const database = localTestConnectionString(process.env.TEST_DATABASE_URL);
const { responses } = apiContract;

function closeServer(server) {
  return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

async function startApp(t, connectionString) {
  const pool = createPool({ connectionString, ssl: false });
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => undefined }).listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      if (server.listening) await closeServer(server);
    } finally {
      await pool.end();
    }
  });
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;
}

async function assertProbe(base, path, expected) {
  const response = await fetch(base + path);
  assert.equal(response.status, expected.status);
  assert.deepEqual(await response.json(), expected.body);
}

test('public health and readiness return 200 with a reachable PostgreSQL database', async (t) => {
  const base = await startApp(t, database);
  await assertProbe(base, '/health', responses.health);
  await assertProbe(base, '/ready', responses.ready);
});

test('health stays available and readiness returns 503 when the SQL connection fails', async (t) => {
  // Reserve a loopback port that closes every connection so pg gets a real transport failure.
  const unavailable = createServer((socket) => socket.destroy()).listen(0, '127.0.0.1');
  await once(unavailable, 'listening');
  t.after(() => closeServer(unavailable));
  const connection = new URL(database);
  connection.hostname = '127.0.0.1';
  connection.port = unavailable.address().port;

  const base = await startApp(t, connection.href);
  await assertProbe(base, '/ready', responses.databaseUnavailable);
  await assertProbe(base, '/health', responses.health);
});

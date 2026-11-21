import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

test('H2 bootstraps accounts once and resolves ownership using real PostgreSQL', async (t) => {
  const connectionString = process.env.TEST_DATABASE_URL;
  assert.ok(connectionString, 'Set TEST_DATABASE_URL to a disposable PostgreSQL database with the Healthora migrations.');
  const database = new URL(connectionString);
  assert.ok(['postgres:', 'postgresql:'].includes(database.protocol) &&
    ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname), 'Use a local PostgreSQL test database.');

  const suffix = randomUUID();
  const alice = { uid: `g03-alice-${suffix}`, name: 'Synthetic Alice' };
  const bob = { uid: `g03-bob-${suffix}` };
  const callerUids = [alice.uid, bob.uid];
  const pool = new pg.Pool({ connectionString, options: '-c role=service_role' });
  const admin = new pg.Pool({ connectionString });
  const claims = new Map([['synthetic-alice-token', alice], ['synthetic-bob-token', bob]]);
  const app = createApp({ allowedOrigins: [], pool, verifyIdToken: async (token) => claims.get(token) });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      if (server.listening) {
        await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      }
      await admin.query('DELETE FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [callerUids]);
    } finally {
      await Promise.all([pool.end(), admin.end()]);
    }
  });

  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;
  const authHeaders = (caller) => ({ Authorization: `Bearer synthetic-${caller}-token` });

  async function bootstrap(caller, forgedIdentity) {
    const response = await fetch(`${base}/auth/bootstrap`, {
      method: 'POST',
      headers: { ...authHeaders(caller), 'Content-Type': 'application/json' },
      body: JSON.stringify(forgedIdentity),
    });
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }

  const initial = await fetch(`${base}/users/me`, { headers: authHeaders('alice') });
  assert.equal(initial.status, 404);
  assert.deepEqual(await initial.json(), apiContract.responses.notFound.body);

  const [first, concurrent] = await Promise.all([bootstrap('alice'), bootstrap('alice')]);
  assert.match(first.userId, /^\d+$/);
  assert.deepEqual(concurrent, first);

  const other = await bootstrap('bob', { userId: first.userId, firebaseUid: alice.uid, displayName: 'Forged name' });
  assert.match(other.userId, /^\d+$/);
  assert.notEqual(other.userId, first.userId);
  claims.set('synthetic-alice-token', { ...alice, name: 'Later Firebase name' });
  assert.deepEqual(await bootstrap('alice'), first);

  const aliceMe = await fetch(`${base}/users/me?userId=${other.userId}&firebaseUid=${bob.uid}`, {
    headers: authHeaders('alice'),
  });
  const bobMe = await fetch(`${base}/users/me?userId=${first.userId}`, { headers: authHeaders('bob') });
  assert.equal(aliceMe.status, 200);
  assert.equal(bobMe.status, 200);
  assert.deepEqual(await aliceMe.json(), { user: { id: first.userId, firebaseUid: alice.uid, displayName: alice.name } });
  assert.deepEqual(await bobMe.json(), { user: { id: other.userId, firebaseUid: bob.uid, displayName: null } });

  const { rowCount } = await admin.query('SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [callerUids]);
  assert.equal(rowCount, 2);

  const client = await admin.connect();
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL ROLE authenticated');
    await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({
      sub: alice.uid,
      aud: 'healthora-test',
      iss: 'https://securetoken.google.com/healthora-test',
    })]);
    const { rows } = await client.query('SELECT firebase_uid FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [callerUids]);
    assert.deepEqual(rows, [{ firebase_uid: alice.uid }]);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
});

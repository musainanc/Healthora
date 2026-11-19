import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const backend = new URL('../', import.meta.url);

test('startup fails before listening when PORT and database settings are missing', () => {
  const result = spawnSync(process.execPath, ['src/server.js'], {
    cwd: backend,
    env: { SystemRoot: process.env.SystemRoot, HEALTHORA_ENV_FILE: 'missing-test.env' },
    encoding: 'utf8',
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /PORT/);
  assert.match(result.stderr, /DATABASE_URL/);
});

test('liveness is independent of PostgreSQL and readiness has a safe failure response', async () => {
  const { createApp } = await import('../src/app.js');
  const queries = [];
  const app = createApp({
    allowedOrigins: ['http://localhost:5173'],
    pool: {
      async query(query) {
        queries.push(query.text);
        throw new Error('private database connection details');
      },
    },
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const health = await fetch(base + '/api/v1/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    assert.deepEqual(queries, []);
    const ready = await fetch(base + '/api/v1/ready', {
      headers: { Origin: 'http://localhost:9999' },
    });
    assert.deepEqual(queries, ['SELECT 1']);
    assert.equal(ready.headers.get('access-control-allow-origin'), null);
    assert.equal(ready.status, 503);
    assert.deepEqual(await ready.json(), {
      error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable.', details: null },
    });
    const missing = await fetch(base + '/api/v1/unknown');
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).error.code, 'NOT_FOUND');
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

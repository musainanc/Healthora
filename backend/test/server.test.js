import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };

const backend = new URL('../', import.meta.url);
const isolatedEnv = {
  SystemRoot: process.env.SystemRoot,
  HEALTHORA_ENV_FILE: 'missing-test.env',
  PORT: '3000',
  DATABASE_URL: 'postgresql://auth_test:test-only@127.0.0.1:5432/healthora_auth_test',
  FIREBASE_PROJECT_ID: 'healthora-auth-test',
};

function inspectConfig(settings) {
  return spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import { loadConfig } from './src/config/env.js';
    const { port, host, allowedOrigins, firebaseProjectId, database } = loadConfig();
    console.log(JSON.stringify({ port, host, allowedOrigins, firebaseProjectId, ssl: database.ssl }));
  `], { cwd: backend, env: { ...isolatedEnv, ...settings }, encoding: 'utf8' });
}

async function assertJsonResponse(response, expected) {
  assert.equal(response.status, expected.status);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), expected.body);
}

test('startup fails before listening when PORT, database or Firebase settings are missing', () => {
  const result = spawnSync(process.execPath, ['src/server.js'], {
    cwd: backend,
    env: { SystemRoot: process.env.SystemRoot, HEALTHORA_ENV_FILE: 'missing-test.env' },
    encoding: 'utf8',
  });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /PORT/);
  assert.match(result.stderr, /DATABASE_URL/);
  assert.match(result.stderr, /FIREBASE_PROJECT_ID/);
});

test('HTTP startup rejects Firebase Auth Emulator even with the other settings present', () => {
  const result = inspectConfig({ FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' });

  assert.equal(result.status, 1);
  assert.match(result.stderr, /FIREBASE_AUTH_EMULATOR_HOST/);
});

test('the server shares an exact origin allowlist and defaults to verified database TLS', () => {
  const defaults = inspectConfig({});
  assert.equal(defaults.status, 0, defaults.stderr);
  assert.deepEqual(JSON.parse(defaults.stdout), {
    port: 3000, host: '127.0.0.1', allowedOrigins: [], firebaseProjectId: 'healthora-auth-test',
    ssl: { rejectUnauthorized: true },
  });

  const local = inspectConfig({
    CORS_ALLOWED_ORIGINS: ' http://localhost:5173, https://preview.example, ', PGSSL_MODE: 'disable',
  });
  assert.equal(local.status, 0, local.stderr);
  assert.deepEqual(JSON.parse(local.stdout).allowedOrigins, ['http://localhost:5173', 'https://preview.example']);
  assert.equal(JSON.parse(local.stdout).ssl, false);

  for (const origin of ['*', 'https://preview.example/path']) {
    const invalid = inspectConfig({ CORS_ALLOWED_ORIGINS: origin });
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /CORS_ALLOWED_ORIGINS must contain exact HTTP\(S\) origins/);
  }
});

test('operational endpoints and errors follow the v1 JSON contract', async (t) => {
  const { createApp } = await import('../src/app.js');
  const queries = [];
  let databaseAvailable = false;
  const app = createApp({
    allowedOrigins: ['http://localhost:5173'],
    pool: {
      async query(query) {
        queries.push(query.text);
        if (!databaseAvailable) throw new Error('private database connection details');
      },
    },
  });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;
  const { responses } = apiContract;

  const health = await fetch(base + '/health', {
    headers: { Origin: 'http://localhost:5173' },
  });
  await assertJsonResponse(health, responses.health);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.equal(health.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.deepEqual(queries, []);

  const unavailable = await fetch(base + '/ready', {
    headers: { Origin: 'http://localhost:9999' },
  });
  await assertJsonResponse(unavailable, responses.databaseUnavailable);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
  assert.equal(unavailable.headers.get('access-control-allow-origin'), null);
  assert.deepEqual(queries, ['SELECT 1']);

  databaseAvailable = true;
  const ready = await fetch(base + '/ready');
  await assertJsonResponse(ready, responses.ready);
  assert.equal(ready.headers.get('cache-control'), 'no-store');
  assert.deepEqual(queries, ['SELECT 1', 'SELECT 1']);

  await assertJsonResponse(await fetch(base + '/unknown'), responses.notFound);
});

test('the weight example uses camelCase and preserves distinct PostgreSQL BIGINT IDs in JSON', () => {
  const { postgres, json } = apiContract.weightMeasurement;
  const parseBigInt = pg.types.getTypeParser(pg.types.builtins.INT8);
  const example = {
    id: parseBigInt(postgres.id),
    userId: parseBigInt(postgres.user_id),
    weightKg: Number(postgres.weight_kg),
    measuredAt: postgres.measured_at,
  };

  assert.deepEqual(JSON.parse(JSON.stringify(example)), json);
});

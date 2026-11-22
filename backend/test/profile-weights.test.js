import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

async function startApp(t) {
  const query = t.mock.fn(async () => ({ rows: [apiContract.authAccount] }));
  const app = createApp({
    allowedOrigins: [],
    pool: { query },
    verifyIdToken: async () => ({ uid: apiContract.authAccount.firebaseUid }),
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));

  function request(path, { method = 'GET', body, contentType, rawBody, authenticated = true } = {}) {
    const headers = {};
    if (authenticated) headers.Authorization = 'Bearer synthetic-token';
    if (contentType || body !== undefined) headers['Content-Type'] = contentType ?? 'application/json';
    return fetch(`http://127.0.0.1:${server.address().port}${apiContract.basePath}${path}`, {
      method, headers, body: rawBody === undefined ? JSON.stringify(body) : Buffer.from(rawBody),
    });
  }
  return { request, query };
}

test('profile, weight and metrics methods require Firebase before looking up an account', async (t) => {
  const { request, query } = await startApp(t);
  for (const [method, path] of [
    ['GET', '/profile'], ['PUT', '/profile'], ['GET', '/weights'], ['POST', '/weights'],
    ['PATCH', '/weights/1'], ['DELETE', '/weights/1'],
    ['PUT', '/profile/goal'], ['GET', '/metrics'],
  ]) {
    const res = await request(path, { method, authenticated: false });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), apiContract.responses.unauthorized.body);
  }
  assert.equal(query.mock.callCount(), 0);
});

test('authenticated profile and weight writes distinguish unsupported media, malformed JSON and invalid JSON shapes', async (t) => {
  const { request, query } = await startApp(t);
  const cases = [
    { contentType: 'text/plain', rawBody: '{}', status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' },
    { rawBody: '{}', status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' },
    { contentType: 'application/json; charset=utf-8', rawBody: '{', status: 400, code: 'INVALID_JSON' },
    { contentType: 'application/json', rawBody: 'null', status: 422, code: 'VALIDATION_FAILED' },
  ];
  for (const [method, path] of [
    ['PUT', '/profile'], ['PUT', '/profile/goal'], ['POST', '/weights'], ['PATCH', '/weights/1'],
  ]) {
    for (const { status, code, ...options } of cases) {
      const res = await request(path, { method, ...options });
      assert.equal(res.status, status, `${method} ${path} ${options.contentType ?? 'missing Content-Type'}`);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      assert.equal((await res.json()).error.code, code);
    }
  }
  const before = query.mock.callCount();
  const unauthenticated = await request('/profile', {
    method: 'PUT', contentType: 'text/plain', rawBody: '{}', authenticated: false,
  });
  assert.equal(unauthenticated.status, 401);
  await unauthenticated.json();
  assert.equal(query.mock.callCount(), before);
  for (const call of query.mock.calls) {
    assert.deepEqual(call.arguments[0].values, [apiContract.authAccount.firebaseUid]);
  }
});

test('validation rejects invalid weights, dates, identifiers and caller-supplied ownership before writes', async (t) => {
  const { request, query } = await startApp(t);
  const invalidWrites = [
    ['PUT', '/profile', null],
    ['POST', '/weights', 42],
    ['PUT', '/profile', { birthDate: '2001-02-29' }],
    ['PUT', '/profile', { birthDate: '2999-01-01' }],
    ['PUT', '/profile', { heightCm: 0 }],
    ['PUT', '/profile', { goalType: 'unknown' }],
    ['PUT', '/profile', { dietaryPreferences: { note: '\u0000' } }],
    ['PUT', '/profile', { userId: '7' }],
    ['POST', '/weights', { weightKg: -1 }],
    ['POST', '/weights', { weightKg: '72' }],
    ['POST', '/weights', { weightKg: 72.001 }],
    ['POST', '/weights', { weightKg: 1000 }],
    ['POST', '/weights', { weightKg: 72, measuredAt: '2001-02-29T00:00:00Z' }],
    ['POST', '/weights', { weightKg: 72, measuredAt: '0001-01-01T00:00:00+01:00' }],
    ['POST', '/weights', { weightKg: 72, measuredAt: '2025-12-31T24:00:00Z' }],
    ['POST', '/weights', { weightKg: 72, measuredAt: '2025-12-31T00:00:00' }],
    ['POST', '/weights', { weightKg: 72, measuredAt: '2999-01-01T00:00:00Z' }],
    ['PATCH', '/weights/1', {}],
    ['PATCH', '/weights/1', { measuredAt: null }],
    ['PATCH', '/weights/9223372036854775808', { weightKg: 70 }],
    ['DELETE', '/weights/9007199254740993x'],
    ['PUT', '/profile/goal', { goalType: 'lose' }],
    ['PUT', '/profile/goal', { goalType: 'weight_loss', targetWeightKg: 75.005 }],
    ['PUT', '/profile/goal', { goalType: 'weight_loss', userId: '7' }],
    ['PUT', '/profile/goal', { goalStartedAt: '2025-12-31T00:00:00Z' }],
    ['PUT', '/profile/goal', { heightCm: 180 }],
  ];
  for (const [method, path, body] of invalidWrites) {
    const res = await request(path, { method, body });
    assert.equal(res.status, 422, `${method} ${path} ${JSON.stringify(body)}`);
    assert.equal((await res.json()).error.code, 'VALIDATION_FAILED');
  }
  assert.equal(query.mock.callCount(), invalidWrites.length);
  for (const call of query.mock.calls) {
    assert.deepEqual(call.arguments[0].values, [apiContract.authAccount.firebaseUid]);
  }
});

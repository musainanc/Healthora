import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

const allowedOrigin = 'http://localhost:5173';
const deniedOrigin = 'https://other.example';
const protectedRoutes = [
  ['POST', '/auth/bootstrap'], ['GET', '/users/me'],
  ['GET', '/profile'], ['PUT', '/profile'], ['PUT', '/profile/goal'],
  ['GET', '/metrics'], ['GET', '/progress'],
  ['GET', '/weights'], ['POST', '/weights'], ['PATCH', '/weights/1'], ['DELETE', '/weights/1'],
  ['GET', '/plans'], ['POST', '/plans'], ['GET', '/plans/1'], ['DELETE', '/plans/1'],
  ['POST', '/plans/1/activate'], ['POST', '/ai/plan-proposals'],
  ['GET', '/calendar'], ['GET', '/check-ins'], ['PUT', '/check-ins/today'], ['GET', '/dashboard'],
  ['GET', '/ai/conversations'], ['POST', '/ai/conversations'], ['DELETE', '/ai/conversations/1'],
  ['GET', '/ai/conversations/1/messages'], ['POST', '/ai/conversations/1/messages'],
  ['POST', '/conversations/1/pdf-insights'],
];

async function startApp(t, options) {
  const server = createApp(options).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;
  return (path, options) => fetch(base + path, { ...options, signal: AbortSignal.timeout(3000) });
}

async function assertContract(response, { status, body }) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await response.json(), body);
}

test('every protected v1 route authenticates before parsing a body or querying PostgreSQL', async (t) => {
  const verifyIdToken = t.mock.fn(async () => {
    throw Object.assign(new Error('Synthetic expired token'), { code: 'auth/id-token-expired' });
  });
  const query = t.mock.fn();
  const request = await startApp(t, { allowedOrigins: [allowedOrigin], verifyIdToken, pool: { query } });

  for (const [method, path] of protectedRoutes) {
    await t.test(`${method} ${path}`, async () => {
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(method);
      const headers = hasBody ? { 'Content-Type': 'application/json' } : {};
      const missing = await request(path, { method, headers: { ...headers, Origin: allowedOrigin }, body: hasBody ? '{' : undefined });
      await assertContract(missing, apiContract.responses.unauthorized);
      assert.equal(missing.headers.get('www-authenticate'), 'Bearer');
      assert.equal(missing.headers.get('cache-control'), 'no-store');
      assert.equal(missing.headers.get('access-control-allow-origin'), allowedOrigin);

      const expired = await request(path, {
        method, body: hasBody ? '{' : undefined,
        headers: { ...headers, Authorization: 'Bearer expired-test-token', Origin: deniedOrigin },
      });
      await assertContract(expired, apiContract.responses.unauthorized);
      assert.equal(expired.headers.get('access-control-allow-origin'), null);

      const preflight = await request(path, {
        method: 'OPTIONS', headers: {
          Origin: allowedOrigin, 'Access-Control-Request-Method': method,
          'Access-Control-Request-Headers': 'authorization,content-type',
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(preflight.headers.get('access-control-allow-origin'), allowedOrigin);
      assert.ok(preflight.headers.get('access-control-allow-methods').split(',').includes(method));
      assert.equal(preflight.headers.get('access-control-allow-headers'), 'authorization,content-type');
    });
  }
  assert.deepEqual(verifyIdToken.mock.calls.map(({ arguments: args }) => args), protectedRoutes.map(() => ['expired-test-token']));
  assert.equal(query.mock.callCount(), 0);
});

test('unmatched v1 requests return the shared 404 even if their body is malformed', async (t) => {
  const request = await startApp(t, { allowedOrigins: [allowedOrigin] });
  for (const path of ['/missing', '/health']) {
    const response = await request(path, {
      method: 'POST', headers: { Origin: allowedOrigin, 'Content-Type': 'application/json' }, body: '{',
    });
    assert.equal(response.headers.get('access-control-allow-origin'), allowedOrigin);
    await assertContract(response, apiContract.responses.notFound);
  }
});

test('invalid percent encoding in a path parameter returns a safe JSON 400', async (t) => {
  const request = await startApp(t, { allowedOrigins: [allowedOrigin] });
  const response = await request('/weights/%ZZ');
  await assertContract(response, {
    status: 400,
    body: { error: { code: 'INVALID_PATH', message: 'Request path contains an invalid parameter.', details: null } },
  });
});

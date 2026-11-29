import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

const allowedOrigin = 'http://localhost:5173';
const deniedOrigin = 'https://other.example';
const multipartType = 'multipart/form-data; boundary=synthetic-test-boundary';
const protectedRoutes = [
  ['POST', '/auth/bootstrap'], ['GET', '/users/me'],
  ['GET', '/profile'], ['PUT', '/profile'], ['PUT', '/profile/goal'],
  ['GET', '/metrics'], ['GET', '/progress'],
  ['GET', '/weights'], ['POST', '/weights'], ['PATCH', '/weights/1'], ['DELETE', '/weights/1'],
  ['GET', '/plans'], ['POST', '/plans'], ['GET', '/plans/1'], ['PATCH', '/plans/1'], ['DELETE', '/plans/1'],
  ['POST', '/plans/1/activate'], ['POST', '/ai/plan-proposals'],
  ['GET', '/calendar'], ['GET', '/check-ins'], ['PUT', '/check-ins/today'], ['GET', '/dashboard'],
  ['GET', '/ai/conversations'], ['POST', '/ai/conversations'], ['PATCH', '/ai/conversations/1'],
  ['DELETE', '/ai/conversations/1'],
  ['GET', '/ai/conversations/1/messages'], ['POST', '/ai/conversations/1/messages'],
  ['POST', '/ai/conversations/1/messages', multipartType],
];
const jsonWrites = [
  ['PUT', '/profile'], ['PUT', '/profile/goal'], ['POST', '/weights'], ['PATCH', '/weights/1'],
  ['POST', '/plans'], ['PATCH', '/plans/1'], ['POST', '/ai/plan-proposals'], ['PUT', '/check-ins/today'],
  ['POST', '/ai/conversations'], ['PATCH', '/ai/conversations/1'], ['POST', '/ai/conversations/1/messages'],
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

test('the route matrix covers each registered API handler', () => {
  const app = createApp({ allowedOrigins: [] });
  // Express 5 registers each router as a layer. Keep both chat POST handlers in the comparison.
  const registered = app.router.stack.flatMap(({ handle }) => (handle.stack ?? []).flatMap(({ route }) =>
    Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${route.path.replaceAll(':id', '1')}`)));
  const expected = [...protectedRoutes, ['GET', '/health'], ['GET', '/ready']]
    .map(([method, path]) => `${method} ${path}`);
  assert.deepEqual(registered.sort(), expected.sort());
});

test('every protected v1 route authenticates before parsing a body or querying PostgreSQL', async (t) => {
  const verifyIdToken = t.mock.fn(async () => {
    throw Object.assign(new Error('Synthetic expired token'), { code: 'auth/id-token-expired' });
  });
  const query = t.mock.fn();
  const request = await startApp(t, { allowedOrigins: [allowedOrigin], verifyIdToken, pool: { query } });

  for (const [method, path, contentType = 'application/json'] of protectedRoutes) {
    const label = contentType === multipartType ? ' (multipart)' : '';
    await t.test(`${method} ${path}${label}`, async () => {
      const hasBody = ['POST', 'PUT', 'PATCH'].includes(method);
      const headers = hasBody ? { 'Content-Type': contentType } : {};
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

test('every account-bound route returns the same 404 for a verified UID without an account', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const request = await startApp(t, {
    allowedOrigins: [], pool: { query }, verifyIdToken: async () => ({ uid: 'uninitialized-test-uid' }),
  });
  const accountBoundRoutes = protectedRoutes.filter(([, path]) => path !== '/auth/bootstrap');
  for (const [method, path, contentType] of accountBoundRoutes) {
    const label = contentType === multipartType ? ' (multipart)' : '';
    await t.test(`${method} ${path}${label}`, async () => {
      const headers = { Authorization: 'Bearer synthetic-token' };
      if (contentType) headers['Content-Type'] = contentType;
      const response = await request(path, { method, headers, body: contentType ? '{' : undefined });
      await assertContract(response, apiContract.responses.notFound);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    });
  }
  assert.equal(query.mock.callCount(), accountBoundRoutes.length);
  for (const { arguments: [{ text, values }] } of query.mock.calls) {
    assert.match(text, /FROM public\.app_users/);
    assert.deepEqual(values, ['uninitialized-test-uid']);
  }
});

test('unmatched v1 requests return the shared 404 even if their body is malformed', async (t) => {
  const request = await startApp(t, { allowedOrigins: [allowedOrigin] });
  for (const path of ['/missing', '/health', '/conversations/1/pdf-insights']) {
    const response = await request(path, {
      method: 'POST', headers: { Origin: allowedOrigin, 'Content-Type': 'application/json' }, body: '{',
    });
    assert.equal(response.headers.get('access-control-allow-origin'), allowedOrigin);
    await assertContract(response, apiContract.responses.notFound);
  }
});

test('an empty CORS allowlist grants no origin access to the public API', async (t) => {
  const request = await startApp(t, { allowedOrigins: [] });
  const response = await request('/health', { headers: { Origin: allowedOrigin } });
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  assert.match(response.headers.get('vary'), /\bOrigin\b/i);
  await assertContract(response, apiContract.responses.health);
});

test('a disallowed origin receives no CORS grant on preflight', async (t) => {
  const request = await startApp(t, { allowedOrigins: [allowedOrigin] });
  const response = await request('/profile', {
    method: 'OPTIONS', headers: { Origin: deniedOrigin, 'Access-Control-Request-Method': 'PUT' },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('JSON writes share media-type and parser errors after account lookup', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [{ id: '1' }] }));
  const request = await startApp(t, {
    allowedOrigins: [allowedOrigin], pool: { query }, verifyIdToken: async () => ({ uid: 'synthetic-owner' }),
  });
  for (const [method, path] of jsonWrites) {
    await t.test(`${method} ${path}`, async () => {
      const headers = { Authorization: 'Bearer synthetic-token' };
      const wrongType = await request(path, {
        method, headers: { ...headers, 'Content-Type': 'text/plain' }, body: '{}',
      });
      await assertContract(wrongType, {
        status: 415,
        body: { error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Content-Type must be application/json.', details: null } },
      });
      const malformed = await request(path, {
        method, headers: { ...headers, 'Content-Type': 'application/json; charset=UTF-8' }, body: '{',
      });
      await assertContract(malformed, apiContract.responses.invalidJson);
    });
  }
  assert.equal(query.mock.callCount(), jsonWrites.length * 2);
  for (const { arguments: [{ text, values }] } of query.mock.calls) {
    assert.match(text, /FROM public\.app_users/);
    assert.deepEqual(values, ['synthetic-owner']);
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

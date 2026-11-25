import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../../src/app.js';

test('protected API responses reject unauthenticated callers without exposing identity or caching errors', async (t) => {
  const verifyIdToken = t.mock.fn(async (token) => {
    throw Object.assign(new Error('Synthetic verifier diagnostic'), {
      code: token === 'expired-fixture' ? 'auth/id-token-expired' : 'auth/invalid-id-token',
    });
  });
  const query = t.mock.fn(async () => assert.fail('Unauthenticated requests must not reach SQL'));
  const server = createApp({ allowedOrigins: [], pool: { query }, verifyIdToken }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  for (const path of ['/plans', '/weights', '/ai/conversations']) {
    for (const authorization of [undefined, 'Bearer', 'Bearer invalid-fixture', 'Bearer expired-fixture']) {
      const headers = authorization ? { Authorization: authorization } : {};
      const response = await fetch(base + path, { headers, signal: AbortSignal.timeout(5000) });
      assert.equal(response.status, 401);
      assert.equal(response.headers.get('www-authenticate'), 'Bearer');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
      assert.match(response.headers.get('content-type'), /^application\/json/);
      assert.deepEqual(await response.json(), {
        error: { code: 'UNAUTHORIZED', message: 'A valid Firebase ID token is required.', details: null },
      });
    }
  }

  assert.equal(verifyIdToken.mock.callCount(), 6);
  assert.equal(query.mock.callCount(), 0);
});

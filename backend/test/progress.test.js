import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

test('progress requires a Firebase token and an existing application account', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const verifyIdToken = async (token) => token === 'valid' ? { uid: 'unbootstrapped' } : undefined;
  const server = createApp({ allowedOrigins: [], pool: { query }, verifyIdToken }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/progress`;

  for (const [token, status, code] of [
    ['', 401, 'UNAUTHORIZED'],
    ['invalid', 401, 'UNAUTHORIZED'],
    ['valid', 404, 'NOT_FOUND'],
  ]) {
    const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).error.code, code);
  }
  assert.equal(query.mock.callCount(), 1);
});

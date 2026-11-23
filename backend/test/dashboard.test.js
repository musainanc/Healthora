import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

async function dashboardRequest(t, pool) {
  const verifyIdToken = async (token) => {
    if (token === 'valid') return { uid: 'synthetic-owner' };
    throw Object.assign(new Error('Synthetic token failure'), {
      code: token === 'expired' ? 'auth/id-token-expired' : 'auth/invalid-id-token',
    });
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}${apiContract.basePath}/dashboard`;
  return (token) => fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

test('dashboard requires valid Firebase authentication and a bootstrapped account', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const request = await dashboardRequest(t, { query });

  for (const token of [undefined, 'invalid', 'expired', 'valid']) {
    const expected = token === 'valid' ? apiContract.responses.notFound : apiContract.responses.unauthorized;
    const response = await request(token);
    assert.equal(response.status, expected.status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (response.status === 401) assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.deepEqual(await response.json(), expected.body);
  }
  assert.equal(query.mock.callCount(), 1);
  assert.deepEqual(query.mock.calls[0].arguments[0].values, ['synthetic-owner']);
});

test('dashboard hides database errors and rolls back and releases the connection', async (t) => {
  const owner = { id: '9007199254740993' };
  const query = t.mock.fn(async (statement) => {
    if (typeof statement === 'string') return {};
    throw new Error('Synthetic private database details');
  });
  const release = t.mock.fn();
  const request = await dashboardRequest(t, {
    query: async () => ({ rows: [owner] }),
    connect: async () => ({ query, release }),
  });
  const response = await request('valid');

  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', details: null },
  });
  assert.equal(query.mock.calls[0].arguments[0], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.deepEqual(query.mock.calls[1].arguments[0].values, [owner.id]);
  assert.equal(query.mock.calls.at(-1).arguments[0], 'ROLLBACK');
  assert.equal(release.mock.callCount(), 1);
  assert.deepEqual(release.mock.calls[0].arguments, [false]);
});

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

async function assertRejectedInputs(t, cases, marker) {
  const query = t.mock.fn(async ({ text, values }) => {
    assert.match(text, /FROM public\.app_users/);
    assert.deepEqual(values, ['security-fixture']);
    return { rows: [{ id: '7' }], rowCount: 1 };
  });
  const generateReply = t.mock.fn(async () => assert.fail('Invalid requests must not reach AI'));
  const app = createApp({
    allowedOrigins: [], pool: { query }, generateReply,
    verifyIdToken: async () => ({ uid: 'security-fixture' }),
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');

  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  for (const [method, path, body, status, code, field] of cases) {
    const response = await fetch(base + path, {
      method,
      headers: { Authorization: 'Bearer test-fixture', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-type'), /^application\/json/);
    const raw = await response.text();
    assert.ok(!raw.includes(marker));
    assert.doesNotMatch(raw, /stack|postgres|syntax error/i);
    const envelope = JSON.parse(raw);
    assert.deepEqual(Object.keys(envelope), ['error']);
    assert.deepEqual(Object.keys(envelope.error), ['code', 'message', 'details']);
    assert.equal(envelope.error.code, code);
    if (field) {
      assert.deepEqual(envelope.error, {
        code, message: 'The request contains an invalid value.', details: { field },
      });
    }
  }
  assert.equal(query.mock.callCount(), cases.length);
  assert.equal(generateReply.mock.callCount(), 0);
}

test('invalid protected inputs produce JSON errors without reflecting submitted text or reaching resource queries', async (t) => {
  const marker = '<b>invalid-fixture</b>';
  const encoded = encodeURIComponent(marker);
  await assertRejectedInputs(t, [
    ['GET', `/plans/${encoded}`, undefined, 422, 'VALIDATION_FAILED'],
    ['GET', `/plans?beforeId=${encoded}`, undefined, 422, 'VALIDATION_FAILED'],
    ['POST', '/plans', { days: marker }, 422, 'VALIDATION_FAILED'],
    ['DELETE', `/weights/${encoded}`, undefined, 422, 'VALIDATION_FAILED'],
    ['POST', '/weights', { weightKg: marker }, 422, 'VALIDATION_FAILED'],
    ['GET', `/ai/conversations/${encoded}/messages`, undefined, 422, 'VALIDATION_FAILED'],
    ['GET', `/ai/conversations/1/messages?afterSequence=${encoded}`, undefined, 422, 'VALIDATION_FAILED'],
    ['POST', '/ai/conversations/1/messages', { requestId: marker, content: [marker] }, 422, 'VALIDATION_FAILED'],
    ['POST', '/weights', { weightKg: 'x'.repeat(100 * 1024) }, 413, 'PAYLOAD_TOO_LARGE'],
  ], 'invalid-fixture');
});

test('plan, weight and chat validators reject SQL-shaped values before resource queries', async (t) => {
  const marker = 'sql-boundary-fixture';
  // A quoted literal with a type cast exercises SQL punctuation without a data-changing statement.
  const input = `'${marker}'::text`;
  const encoded = encodeURIComponent(input);
  const cases = [
    ['GET', `/plans/${encoded}`, undefined, 'id'],
    ['GET', `/plans?beforeId=${encoded}`, undefined, 'id'],
    ['POST', '/ai/plan-proposals', { planId: input }, 'id'],
    ['DELETE', `/weights/${encoded}`, undefined, 'id'],
    ['POST', '/weights', { weightKg: input }, 'weightKg'],
    ['GET', `/ai/conversations/${encoded}/messages`, undefined, 'id'],
    ['GET', `/ai/conversations/1/messages?afterSequence=${encoded}`, undefined, 'afterSequence'],
    ['POST', '/ai/conversations/1/messages', { content: 'Synthetic question', requestId: 'sql-fixture', locale: input }, 'locale'],
  ];
  await assertRejectedInputs(t, cases.map(([method, path, body, field]) =>
    [method, path, body, 422, 'VALIDATION_FAILED', field]), marker);
});

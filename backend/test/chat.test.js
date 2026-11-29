import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

test('conversation routes require Firebase authentication before parsing the body', async (t) => {
  const app = createApp({ allowedOrigins: [], verifyIdToken: async () => undefined });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const response = await fetch(`http://127.0.0.1:${server.address().port}${apiContract.basePath}/ai/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  });
  assert.equal(response.status, 401);
  assert.equal(response.headers.get('www-authenticate'), 'Bearer');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), apiContract.responses.unauthorized.body);
});

test('conversation requests reject invalid fields before writing data', async (t) => {
  let queries = 0;
  const app = createApp({
    allowedOrigins: [],
    verifyIdToken: async () => ({ uid: 'synthetic-owner' }),
    pool: {
      async query() {
        queries += 1;
        return { rows: [{ id: '9007199254740993' }] };
      },
    },
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}/ai/conversations`;
  const headers = { Authorization: 'Bearer synthetic-token', 'Content-Type': 'application/json' };
  const cases = [
    ['', 'POST', '{"userId":"9"}', 'userId'],
    ['', 'POST', '{"title":"\\u0000"}', 'title'],
    ['/1', 'PATCH', '{"title":" "}', 'title'],
    ['/1', 'PATCH', '{"userId":"9"}', 'userId'],
    ['/0', 'PATCH', '{"title":"Renamed"}', 'id'],
    ['/9223372036854775808/messages', 'GET', undefined, 'id'],
    ['/1/messages?limit=0', 'GET', undefined, 'limit'],
    ['/1/messages?afterSequence=1&afterSequence=2', 'GET', undefined, 'afterSequence'],
    ['/1/messages', 'POST', '{"content":" ","requestId":"one"}', 'content'],
    ['/1/messages', 'POST', '{"content":"hello"}', 'requestId'],
    ['/1/messages', 'POST', '{"content":"hello","requestId":"\\ud800"}', 'requestId'],
    ['/1/messages', 'POST', '{"content":"hello","requestId":"one","locale":"fr"}', 'locale'],
  ];
  for (const [path, method, body, field] of cases) {
    const response = await fetch(base + path, { method, headers, body });
    assert.equal(response.status, 422, field);
    assert.deepEqual((await response.json()).error.details, { field });
  }
  assert.equal(queries, cases.length);
});

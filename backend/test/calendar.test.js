import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

test('calendar requires an owned account and a bounded range of Istanbul dates', async (t) => {
  const pool = {
    async query(_sql, [identity]) {
      return { rows: identity === 'owner' ? [{ id: '1' }] : [] };
    },
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async (uid) => ({ uid }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/calendar`;
  const get = async (query, caller) => {
    const response = await fetch(url + query, {
      headers: caller ? { Authorization: `Bearer ${caller}` } : {},
    });
    return [response.status, await response.json(), response.headers.get('cache-control')];
  };

  const valid = '?from=2028-02-29&to=2028-04-30';
  assert.equal((await get(valid))[0], 401);
  assert.equal((await get(valid, 'unbootstrapped'))[0], 404);
  assert.equal((await get(valid, 'owner'))[2], 'no-store');

  for (const [query, field] of [
    ['?to=2028-02-29', 'from'],
    ['?from=2028-02-29', 'to'],
    ['?from=2027-02-29&to=2027-03-01', 'from'],
    ['?from=2028-02-29T00:00:00Z&to=2028-03-01', 'from'],
    ['?from=2028-03-01&to=2028-02-29', 'to'],
    ['?from=2028-02-29&to=2028-05-01', 'to'],
    [valid + '&from=2028-02-29', 'from'],
    [valid + '&userId=2', 'userId'],
  ]) {
    const [status, body] = await get(query, 'owner');
    assert.equal(status, 422, query);
    assert.equal(body.error.code, 'VALIDATION_FAILED');
    assert.equal(body.error.details.field, field);
  }
  assert.equal((await get(valid, 'owner'))[0], 200);
});

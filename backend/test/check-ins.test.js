import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

async function fixture(t, pool) {
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async (uid) => ({ uid }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1/check-ins`;
  return async (path, { method = 'GET', token = 'owner', raw, mediaType = 'application/json' } = {}) => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    if (raw !== undefined) headers['Content-Type'] = mediaType;
    const response = await fetch(base + path, { method, headers, body: raw });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  };
}

function expectError(result, status, code) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  assert.equal(result.body.error.code, code);
}

test('check-in validation rejects invalid writes before acquiring a transaction', async (t) => {
  const connect = t.mock.fn(() => assert.fail('An invalid request opened a write transaction'));
  const request = await fixture(t, {
    query: async ({ values }) => ({ rows: values[0] === 'owner' ? [{ id: '12' }] : [] }),
    connect,
  });
  const put = (raw, options) => request('/today', { method: 'PUT', raw, ...options });
  expectError(await put('{', { token: null }), 401, 'UNAUTHORIZED');
  expectError(await put('{', { token: 'unbootstrapped' }), 404, 'NOT_FOUND');
  expectError(await put('{'), 400, 'INVALID_JSON');
  expectError(await put('{}', { mediaType: 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  expectError(await put(), 415, 'UNSUPPORTED_MEDIA_TYPE');
  for (const value of [null, true, [], {}, { followedPlan: null }, { followedPlan: 1 },
    { followedPlan: 'true' }, { followedPlan: true, planId: '1' },
    ...[null, {}, { checkDate: '2026-02-30', planId: '1' }, { checkDate: '2026-01-01', planId: 1 },
      { checkDate: '2026-01-01', planId: '9223372036854775808' },
      { checkDate: '2026-01-01', planId: '1', userId: '2' }]
      .map((expected) => ({ followedPlan: true, expected }))]) {
    expectError(await put(JSON.stringify(value)), 422, 'VALIDATION_FAILED');
  }
  expectError(await request('?from=2028-03-01&to=2028-02-29'), 422, 'VALIDATION_FAILED');
  expectError(await request('?from=2028-02-29&to=2028-03-01&userId=2'), 422, 'VALIDATION_FAILED');
  assert.equal(connect.mock.callCount(), 0);
});

test('check-in writes bind the verified owner, calculate one local date and preserve conflicts', async (t) => {
  const ownerId = '9007199254740993';
  const planId = '9007199254740995';
  const today = '2027-01-01';
  const checkIn = { checkDate: today, planId, planDayNumber: 1, followedPlan: false };
  const ownerLock = ['SELECT id FROM public.app_users WHERE id = $1 FOR NO KEY UPDATE', [ownerId]];
  const dateQuery = [/statement_timestamp\(\) AT TIME ZONE 'Europe\/Istanbul'/, undefined, [{ today }]];
  const planQuery = [/FROM public.nutrition_plans/, [ownerId, today], [{ id: planId, day_number: 1 }]];
  const upsert = [/ON CONFLICT \(user_id, check_date\)/, [ownerId, today, planId, 1, false]];
  const steps = [];
  const release = t.mock.fn();
  const request = await fixture(t, {
    async query(query, values) {
      if (typeof query !== 'string') return { rows: [{ id: ownerId }] };
      assert.match(query, /LEFT JOIN public.plan_check_ins/);
      assert.deepEqual(values, [ownerId, today, today]);
      return { rows: [checkIn] };
    },
    async connect() {
      return {
        release,
        async query(sql, values) {
          const next = steps.shift();
          assert.ok(next, 'Unexpected SQL statement');
          const [expected, args, rows = []] = next;
          if (typeof expected === 'string') assert.equal(sql, expected);
          else assert.match(sql, expected);
          assert.deepEqual(values, args);
          return { rows, rowCount: rows.length };
        },
      };
    },
  });
  const put = (expected) => request('/today', { method: 'PUT', raw: JSON.stringify({ followedPlan: false, expected }) });
  const begin = ['BEGIN ISOLATION LEVEL READ COMMITTED'];
  const owned = [...ownerLock, [{ id: ownerId }]];

  steps.push(begin, owned, dateQuery, planQuery, [...upsert, [checkIn]], ['COMMIT']);
  assert.deepEqual(await put({ checkDate: today, planId }), { status: 200, body: { checkIn } });
  assert.deepEqual(await request(`?from=${today}&to=${today}`), { status: 200, body: { checkIns: [checkIn] } });

  for (const expected of [{ checkDate: '2026-12-31', planId }, { checkDate: today, planId: '1' }]) {
    steps.push(begin, owned, dateQuery, planQuery, ['ROLLBACK']);
    expectError(await put(expected), 409, 'CHECK_IN_CONTEXT_CHANGED');
  }
  steps.push(begin, owned, dateQuery, planQuery, upsert, ['ROLLBACK']);
  expectError(await put(), 409, 'CHECK_IN_PLAN_CHANGED');
  steps.push(begin, owned, dateQuery, planQuery.slice(0, 2), ['ROLLBACK']);
  expectError(await put(), 409, 'CHECK_IN_NO_PLAN');
  steps.push(begin, ownerLock, ['COMMIT']);
  expectError(await put(), 404, 'NOT_FOUND');
  assert.equal(steps.length, 0);
  assert.deepEqual(release.mock.calls.map(({ arguments: args }) => args), Array.from({ length: 6 }, () => [false]));
});

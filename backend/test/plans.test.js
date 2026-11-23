import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

test('plan save requires authentication and a complete 21-day proposal', async (t) => {
  const pool = { query: async () => ({ rows: [{ id: '1' }] }) };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => ({ uid: 'fixture' }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/plans`;
  const days = Array.from({ length: 22 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
  }));
  const send = async (planDays, authorized = true) => {
    const headers = { 'Content-Type': 'application/json' };
    if (authorized) headers.Authorization = 'Bearer fixture';
    const response = await fetch(url, {
      method: 'POST', headers,
      body: JSON.stringify({ clientRequestId: 'fixture', plan: { title: 'Fixture', days: planDays } }),
    });
    await response.text();
    return response.status;
  };

  assert.equal(await send(days.slice(0, 21), false), 401);
  assert.equal(await send(days.slice(0, 20)), 422);
  assert.equal(await send(days), 422);
  assert.equal(await send([{ dayNumber: 1, meals: [] }, ...days.slice(1, 21)]), 422);
  assert.equal(await send([days[1], ...days.slice(1, 21)]), 422);
});

test('plan saves accept large valid proposals and reject bodies over 2 MiB', async (t) => {
  let insertedPlans = 0;
  const client = {
    async query(sql) {
      if (sql.includes('FROM public.app_users')) return { rowCount: 1 };
      if (sql.includes('FROM public.nutrition_plans')) return { rowCount: 0 };
      if (sql.includes('FROM public.user_profiles')) return { rows: [] };
      if (sql.startsWith('INSERT INTO public.nutrition_plans')) {
        insertedPlans += 1;
        return { rows: [{ id: '1', status: 'saved' }] };
      }
      return {};
    },
    release() {},
  };
  const pool = {
    query: async () => ({ rows: [{ id: '1' }] }),
    connect: async () => client,
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => ({ uid: 'fixture' }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const headers = { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' };
  const days = Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1,
    meals: ['breakfast', 'lunch', 'dinner'].map((mealType) => ({
      mealType,
      title: 'Fixture meal',
      description: 'x'.repeat(1000),
      portionDescription: 'y'.repeat(1000),
    })),
  }));
  const body = JSON.stringify({ clientRequestId: 'large-fixture', plan: { title: 'Fixture plan', days } });
  const byteLength = Buffer.byteLength(body);
  assert.ok(byteLength > 100 * 1024);
  const saved = await fetch(base + '/plans', { method: 'POST', headers, body });
  assert.equal(saved.status, 201, await saved.text());
  assert.equal(insertedPlans, 1);

  const oversized = body + ' '.repeat(2 * 1024 * 1024 - byteLength + 1);
  const rejected = await fetch(base + '/plans', { method: 'POST', headers, body: oversized });
  assert.equal(rejected.status, 413);
  assert.equal((await rejected.json()).error.code, 'PAYLOAD_TOO_LARGE');
  assert.equal(insertedPlans, 1);

  const profile = await fetch(base + '/profile', { method: 'PUT', headers, body });
  assert.equal(profile.status, 413);
  assert.equal((await profile.json()).error.code, 'PAYLOAD_TOO_LARGE');
});

test('plan reads require authentication and return an empty owned list', async (t) => {
  const history = Array.from({ length: 26 }, (_, index) => ({
    id: String(57 - index), title: 'Fixture plan', status: 'archived',
  }));
  const detail = { ...history[0], days: [{ dayNumber: 1, meals: [] }] };
  const pool = {
    async query(sql, params) {
      if (sql.text?.includes('FROM public.app_users')) return { rows: [{ id: '7' }] };
      assert.equal(params[0], '7');
      if (sql.includes('ORDER BY nutrition_plans.id')) {
        assert.equal(params[2], 26);
        return { rows: params[1] === '58' ? history : [] };
      }
      if (params[1] === detail.id) return { rows: [detail] };
      return { rows: [] };
    },
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => ({ uid: 'fixture' }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/plans`;
  const headers = { Authorization: 'Bearer fixture' };
  assert.equal((await fetch(url)).status, 401);
  const response = await fetch(url, { headers });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { plans: [], nextBeforeId: null });
  assert.equal((await fetch(url + '?beforeId=0', { headers })).status, 422);
  assert.equal((await fetch(url + '?beforeId=1&beforeId=2', { headers })).status, 422);
  assert.equal((await fetch(url + '/42', { headers })).status, 404);

  const older = await fetch(url + '?beforeId=58', { headers });
  assert.equal(older.status, 200);
  assert.deepEqual(await older.json(), { plans: history.slice(0, 25), nextBeforeId: '33' });
  const owned = await fetch(url + '/' + detail.id, { headers });
  assert.equal(owned.status, 200);
  assert.equal(owned.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await owned.json(), { plan: detail });
});

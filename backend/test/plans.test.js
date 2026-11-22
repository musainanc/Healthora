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

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

test('a plan can be renamed by its owner with a trimmed, bounded title', async (t) => {
  const updates = [];
  const pool = {
    async query(sql, params) {
      if (sql.text?.includes('FROM public.app_users')) return { rows: [{ id: '7' }] };
      assert.match(sql, /^UPDATE public\.nutrition_plans SET title = \$3 WHERE user_id = \$1 AND id = \$2/);
      updates.push(params);
      if (params[1] === '44') throw Object.assign(new Error('Create a new plan version'), { code: '23514' });
      // Only plan 42 belongs to the caller.
      return { rows: params[1] === '42' ? [{ id: '42', title: params[2], status: 'active', version: 1 }] : [] };
    },
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => ({ uid: 'fixture' }) })
    .listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/plans`;
  const rename = (path, body, headers = { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' }) =>
    fetch(url + path, { method: 'PATCH', headers, body: JSON.stringify(body) });

  assert.equal((await rename('/42', { title: 'Yaz programım' }, { 'Content-Type': 'application/json' })).status, 401);

  const renamed = await rename('/42', { title: '  Yaz programım  ' });
  assert.equal(renamed.status, 200);
  assert.deepEqual(await renamed.json(), { plan: { id: '42', title: 'Yaz programım', status: 'active', version: 1 } });
  assert.deepEqual(updates.at(-1), ['7', '42', 'Yaz programım']);

  // Another user's or a missing plan is not found.
  assert.equal((await rename('/43', { title: 'Taken' })).status, 404);
  // A database that still guards published titles answers with a clear conflict, not a 500.
  const guarded = await rename('/44', { title: 'Guarded' });
  assert.equal(guarded.status, 409);
  assert.equal((await guarded.json()).error.code, 'PLAN_RENAME_UNAVAILABLE');

  const calls = updates.length;
  for (const [path, body, field] of [
    ['/42', { title: '   ' }, 'title'],
    ['/42', { title: 'x'.repeat(201) }, 'title'],
    ['/42', { title: 7 }, 'title'],
    ['/42', { title: 'Plan', days: [] }, 'body'],
    ['/0', { title: 'Plan' }, 'id'],
  ]) {
    const response = await rename(path, body);
    assert.equal(response.status, 422, JSON.stringify(body));
    assert.equal((await response.json()).error.details.field, field);
  }
  assert.equal(updates.length, calls);
  // A 200-character title, counted in code points, is accepted.
  assert.equal((await rename('/42', { title: '🍋'.repeat(200) })).status, 200);
});

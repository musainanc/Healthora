import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

// Records the SQL issued inside the owner-locked plan transaction.
function fakeDatabase({ checkedInToday = false, ownedPlan = { id: '31', status: 'saved' } } = {}) {
  const writes = [];
  const client = {
    async query(sql, args = []) {
      if (/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM public.app_users WHERE id = $1 FOR NO KEY UPDATE')) return { rows: [{ id: '7' }], rowCount: 1 };
      if (sql.includes("AT TIME ZONE 'Europe/Istanbul'")) return { rows: [{ today: '2026-01-31' }] };
      if (sql.includes('FROM public.plan_check_ins WHERE user_id = $1 AND check_date')) {
        return { rows: checkedInToday ? [{}] : [], rowCount: checkedInToday ? 1 : 0 };
      }
      if (sql.includes('AND id = $2 FOR UPDATE')) return { rows: ownedPlan ? [ownedPlan] : [], rowCount: ownedPlan ? 1 : 0 };
      if (/^\s*SELECT/.test(sql)) return { rows: [], rowCount: 0 };
      writes.push({ sql: sql.replace(/\s+/g, ' ').trim(), args });
      if (sql.includes("SET status = 'active'")) return { rows: [{ id: '31', status: 'active', startDate: args[2], activeFrom: args[2] }] };
      if (sql.includes('DELETE FROM public.nutrition_plans')) return { rows: ownedPlan ? [{ id: ownedPlan.id }] : [] };
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const pool = {
    async query(sql) {
      const text = typeof sql === 'object' ? sql.text : sql;
      return text.includes('firebase_uid =') ? { rows: [{ id: '7' }] } : { rows: [], rowCount: 0 };
    },
    connect: async () => client,
  };
  return { pool, writes };
}

async function serve(t, pool) {
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken: async () => ({ uid: 'owner' }) }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  return (method, path) => fetch(`http://127.0.0.1:${server.address().port}/api/v1${path}`, {
    method, headers: { Authorization: 'Bearer owner' },
  });
}

test('a plan can be activated after a same-day check-in and starts tomorrow', async (t) => {
  const checked = fakeDatabase({ checkedInToday: true });
  const response = await (await serve(t, checked.pool))('POST', '/plans/31/activate');
  assert.equal(response.status, 200);
  assert.equal((await response.json()).plan.activeFrom, '2026-02-01');
  const [archive, activate] = checked.writes;
  assert.match(archive.sql, /SET status = 'archived', active_until = \$2/);
  assert.deepEqual(archive.args, ['7', '2026-02-01']);
  assert.deepEqual(activate.args, ['7', '31', '2026-02-01']);
  assert.equal(checked.writes.some(({ sql }) => /plan_check_ins/.test(sql)), false);

  const fresh = fakeDatabase();
  const started = await (await serve(t, fresh.pool))('POST', '/plans/31/activate');
  assert.equal((await started.json()).plan.activeFrom, '2026-01-31');
  assert.deepEqual(fresh.writes[0].args, ['7', '2026-01-31']);
});

test('an owned plan and its check-ins can be deleted while foreign plans return 404', async (t) => {
  const owned = fakeDatabase({ ownedPlan: { id: '31', status: 'archived' } });
  const response = await (await serve(t, owned.pool))('DELETE', '/plans/31');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id: '31' });
  assert.deepEqual(owned.writes.map(({ sql, args }) => [sql.split(' WHERE')[0], args]), [
    ['DELETE FROM public.plan_check_ins', ['7', '31']],
    ['DELETE FROM public.nutrition_plans', ['7', '31']],
  ]);

  const foreign = fakeDatabase({ ownedPlan: null });
  const missing = await (await serve(t, foreign.pool))('DELETE', '/plans/31');
  assert.equal(missing.status, 404);
  assert.deepEqual(foreign.writes, []);
  const invalid = await (await serve(t, foreign.pool))('DELETE', '/plans/abc');
  assert.equal(invalid.status, 422);
});

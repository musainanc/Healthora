import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { savePlan } from '../src/repositories/plans.repository.js';
import { readPlanSave } from '../src/validation/plans.js';
import { localTestConnectionString } from './local-database.js';

function payload(clientRequestId) {
  const days = Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
  }));
  days[0].meals.push({ mealType: 'snack', title: 'Apple', caloriesKcal: 0 });
  return { clientRequestId, plan: { title: ' Fixture plan ', days: days.reverse() } };
}

test('G09 saves and activates owned plans transactionally in PostgreSQL', async (t) => {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const suffix = randomUUID();
  const alice = `g09-alice-${suffix}`;
  const bob = `g09-bob-${suffix}`;
  const admin = new pg.Pool({ connectionString });
  const pool = new pg.Pool({ connectionString, options: '-c role=service_role' });
  const app = createApp({
    allowedOrigins: [],
    pool,
    verifyIdToken: async (token) => token === alice || token === bob ? { uid: token } : undefined,
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
        (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [[alice, bob]]);
      await admin.query('DELETE FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [[alice, bob]]);
    } finally {
      await Promise.all([pool.end(), admin.end()]);
    }
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  async function post(caller, path, body) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  }

  async function save(key, caller = alice) {
    const response = await post(caller, '/plans', payload(key));
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.plan;
  }

  const activate = (id, caller = alice) => post(caller, `/plans/${id}/activate`);
  const { body: { userId } } = await post(alice, '/auth/bootstrap');
  const { body: { userId: bobId } } = await post(bob, '/auth/bootstrap');

  const duplicates = await Promise.all([post(alice, '/plans', payload('old')), post(alice, '/plans', payload('old'))]);
  assert.deepEqual(duplicates.map(({ status }) => status).sort(), [200, 201]);
  const { plan: old } = duplicates[0].body;
  assert.deepEqual(duplicates[1].body.plan, old);
  assert.equal(old.status, 'saved');
  assert.equal(old.startDate, null);
  assert.equal(old.activeFrom, null);
  assert.equal(old.title, 'Fixture plan');
  assert.notEqual((await save('old', bob)).id, old.id);
  assert.deepEqual(await activate(old.id, bob), await activate('9223372036854775807', bob));
  await admin.query('INSERT INTO public.user_profiles (user_id, dietary_preferences) VALUES ($1, $2)', [
    bobId, JSON.stringify({ allergies: ['peanuts'] }),
  ]);
  const unverified = await post(bob, '/plans', payload('unverified'));
  assert.equal(unverified.status, 422);
  assert.equal(unverified.body.error.code, 'PLAN_DIET_UNVERIFIED');
  assert.equal((await activate(old.id, bob)).status, 404);

  const { rows: meals } = await admin.query(
    `SELECT day_number, sort_order, calories FROM public.plan_days
     JOIN public.plan_meals ON plan_day_id = plan_days.id
     WHERE plan_id = $1 ORDER BY day_number, sort_order`, [old.id],
  );
  assert.deepEqual(meals.map(({ day_number }) => day_number), [1, ...Array.from({ length: 21 }, (_, i) => i + 1)]);
  assert.deepEqual(meals.slice(0, 2), [
    { day_number: 1, sort_order: 1, calories: null },
    { day_number: 1, sort_order: 2, calories: '0.00' },
  ]);

  // Bypass HTTP validation deliberately to fail the deferred SQL constraint at COMMIT.
  const broken = readPlanSave(payload('rollback'));
  broken.days.pop();
  await assert.rejects(savePlan(pool, userId, broken), { code: '23514' });
  const { rowCount: remaining } = await admin.query(
    'SELECT id FROM public.nutrition_plans WHERE user_id = $1 AND client_request_id = $2', [userId, 'rollback'],
  );
  assert.equal(remaining, 0);
  const first = await save('rollback');
  const second = await save('second');

  await admin.query(`UPDATE public.nutrition_plans SET status = 'active',
    start_date = (now() AT TIME ZONE 'Europe/Istanbul')::date - 1,
    active_from = (now() AT TIME ZONE 'Europe/Istanbul')::date - 1 WHERE id = $1`, [old.id]);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    SELECT user_id, id, start_date, 1, true FROM public.nutrition_plans WHERE id = $1`, [old.id]);

  const activations = await Promise.all([activate(first.id), activate(second.id)]);
  assert.deepEqual(activations.map(({ status }) => status), [200, 200]);
  const { rows: current } = await admin.query(
    "SELECT id, start_date::text FROM public.nutrition_plans WHERE user_id = $1 AND status = 'active'", [userId],
  );
  assert.equal(current.length, 1);
  const [active] = current;
  assert.ok([first.id, second.id].includes(active.id));

  const { rows: [history] } = await admin.query(
    `SELECT plan.status, plan.active_until::text, plan.start_date::text, check_in.check_date::text,
            check_in.followed_plan
     FROM public.nutrition_plans AS plan JOIN public.plan_check_ins AS check_in ON check_in.plan_id = plan.id
     WHERE plan.id = $1 AND plan.user_id = $2`, [old.id, userId],
  );
  assert.deepEqual(history, {
    status: 'archived', active_until: active.start_date, start_date: history.check_date,
    check_date: history.check_date, followed_plan: true,
  });
  assert.equal((await activate(old.id)).body.error.code, 'PLAN_NOT_SAVED');

  const replacement = await save('replacement');
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 1, false)`, [userId, active.id, active.start_date]);
  const blocked = await activate(replacement.id);
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error.code, 'PLAN_CHECK_IN_EXISTS');
  assert.equal((await activate(active.id)).status, 200);
  const { rows: [states] } = await admin.query(`SELECT
    (SELECT status FROM public.nutrition_plans WHERE id = $1) AS active,
    (SELECT status FROM public.nutrition_plans WHERE id = $2) AS replacement`, [active.id, replacement.id]);
  assert.deepEqual(states, { active: 'active', replacement: 'saved' });
});

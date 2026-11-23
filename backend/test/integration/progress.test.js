import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accountFixture } from '../../integration-tests/account-fixture.js';
import { savePlan } from '../../src/repositories/plans.repository.js';

const clockExpression = /statement_timestamp\(\)(?= AT TIME ZONE 'Europe\/Istanbul')/;

function useFixedClock(pool, readInstant) {
  // Change only the clock input; PostgreSQL still handles the calendar date and streak.
  pool.on('connect', (client) => {
    const query = client.query.bind(client);
    client.query = (statement, ...args) => {
      if (typeof statement === 'string' && clockExpression.test(statement)) {
        return query(statement.replace(clockExpression, '$1::timestamptz'), [readInstant()]);
      }
      if (statement?.text?.startsWith('WITH RECURSIVE today AS')) {
        return query({
          text: statement.text.replace(clockExpression, '$2::timestamptz'),
          values: [...statement.values, readInstant()],
        }, ...args);
      }
      return query(statement, ...args);
    };
  });
}

function api(base, token) {
  return async (path, { method = 'GET', body, status = 200 } = {}) => {
    const headers = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const payload = await response.json();
    assert.equal(response.status, status, JSON.stringify(payload));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return payload;
  };
}

async function clearCheckIns(admin, users) {
  await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
    (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [users]);
}

async function createFixturePlan(pool, userId, clientRequestId) {
  const { plan } = await savePlan(pool, userId, {
    clientRequestId, title: 'Fixture plan', days: Array.from({ length: 21 }, (_, index) => ({
      dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
    })),
  });
  return plan.id;
}

async function addCheckIn(admin, planId, checkDate) {
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    SELECT user_id, id, $2::date, ($2::date - start_date) % 21 + 1, true
    FROM public.nutrition_plans WHERE id = $1`, [planId, checkDate]);
}

test('G22 reads an owned streak across plan versions and stops at the first No or missing day', async (t) => {
  const { alice, bob, admin, pool, base } = await accountFixture(t, 'g22-streak', clearCheckIns, { dateStyle: 'SQL,DMY' });
  let instant = '2026-01-22T20:59:59.999Z';
  useFixedClock(pool, () => instant);
  const request = api(base, alice);
  const other = api(base, bob);
  const { userId } = await request('/auth/bootstrap', { method: 'POST' });
  const { userId: otherId } = await other('/auth/bootstrap', { method: 'POST' });
  const previous = await createFixturePlan(pool, userId, 'previous');
  const current = await createFixturePlan(pool, userId, 'current');
  const foreign = await createFixturePlan(pool, otherId, 'foreign');
  await admin.query(`UPDATE public.nutrition_plans SET status = 'archived', start_date = '2026-01-17',
    active_from = '2026-01-17', active_until = '2026-01-21' WHERE id = $1`, [previous]);
  await admin.query(`UPDATE public.nutrition_plans SET status = 'active', start_date = '2026-01-21',
    active_from = '2026-01-21' WHERE id = $1`, [current]);
  await admin.query(`UPDATE public.nutrition_plans SET status = 'active', start_date = '2026-01-19',
    active_from = '2026-01-19' WHERE id = $1`, [foreign]);
  await addCheckIn(admin, previous, '2026-01-18');
  await addCheckIn(admin, previous, '2026-01-20');
  await addCheckIn(admin, current, '2026-01-21');

  const read = async () => {
    const { checkDate, todayStatus, streakCount } = await request(`/progress?userId=${otherId}`);
    return { checkDate, todayStatus, streakCount };
  };
  assert.deepEqual(await read(), { checkDate: '2026-01-22', todayStatus: 'unanswered', streakCount: 2 });
  await addCheckIn(admin, foreign, '2026-01-19');
  assert.equal((await read()).streakCount, 2);
  assert.equal((await other('/progress')).streakCount, 0);

  await addCheckIn(admin, previous, '2026-01-19');
  await admin.query(`UPDATE public.plan_check_ins SET followed_plan = false
    WHERE user_id = $1 AND check_date = '2026-01-19'`, [userId]);
  assert.equal((await read()).streakCount, 2);

  const answer = (followedPlan) => request('/check-ins/today', { method: 'PUT', body: { followedPlan } });
  await answer(true);
  assert.deepEqual(await read(), { checkDate: '2026-01-22', todayStatus: 'yes', streakCount: 3 });
  await answer(false);
  assert.deepEqual(await read(), { checkDate: '2026-01-22', todayStatus: 'no', streakCount: 0 });
  await answer(true);
  instant = '2026-01-22T21:00:00.000Z';
  assert.deepEqual(await read(), { checkDate: '2026-01-23', todayStatus: 'unanswered', streakCount: 3 });
});

test('G22 uses only owned measurements and leaves adherence unchanged when weight changes', async (t) => {
  const { alice, bob, pool, base } = await accountFixture(t, 'g22-weight', clearCheckIns);
  useFixedClock(pool, () => '2026-01-22T12:00:00.000Z');
  const request = api(base, alice);
  const other = api(base, bob);
  const { userId } = await request('/auth/bootstrap', { method: 'POST' });
  await other('/auth/bootstrap', { method: 'POST' });
  const plan = await createFixturePlan(pool, userId, 'current');
  await request(`/plans/${plan}/activate`, { method: 'POST' });
  await request('/check-ins/today', { method: 'PUT', body: { followedPlan: true } });

  const addWeight = (client, weightKg, measuredAt) => client('/weights', {
    method: 'POST', status: 201, body: { weightKg, measuredAt },
  });
  const profile = { goalType: 'weight_loss', targetWeightKg: 75.35 };
  await other('/profile', { method: 'PUT', body: { goalType: 'weight_gain', targetWeightKg: 100 } });
  await addWeight(other, 99.99, '2020-02-04T12:00:00Z');
  const empty = {
    checkDate: '2026-01-22', todayStatus: 'yes', streakCount: 1,
    currentWeightKg: null, goalType: null, targetWeightKg: null, goalStartWeightKg: null,
    weightChangeKg: null, remainingWeightKg: null, goalReached: null,
  };
  assert.deepEqual(await request('/progress'), empty);
  await request('/profile', { method: 'PUT', body: profile });
  assert.deepEqual(await request('/progress'), { ...empty, ...profile });

  const initial = await addWeight(request, 80.17, '2020-02-02T12:00:00Z');
  const withoutBaseline = {
    ...empty, ...profile, currentWeightKg: 80.17, remainingWeightKg: 4.82, goalReached: false,
  };
  assert.deepEqual(await request('/progress'), withoutBaseline);
  const target = { ...profile, targetWeightKg: 75 };
  await request('/profile/goal', { method: 'PUT', body: target });
  const latest = await addWeight(request, 74.91, '2020-02-03T12:00:00Z');
  const backfill = await addWeight(request, 77, '2020-02-01T12:00:00Z');
  const achieved = {
    ...empty, ...target, currentWeightKg: 74.91, goalStartWeightKg: 80.17,
    weightChangeKg: -5.26, remainingWeightKg: 0, goalReached: true,
  };
  assert.deepEqual(await request('/progress'), achieved);
  for (const entry of [initial, latest, backfill]) {
    await request(`/weights/${entry.weight.id}`, { method: 'DELETE' });
  }
  assert.deepEqual(await request('/progress'), { ...empty, ...target, goalStartWeightKg: 80.17 });
});

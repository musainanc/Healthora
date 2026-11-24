import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { accountFixture } from '../../integration-tests/account-fixture.js';
import { istanbulCalendarDate } from '../../src/calendar-date.js';
import { savePlan } from '../../src/repositories/plans.repository.js';

const dayMs = 86_400_000;
const beforeMidnight = '2026-01-22T20:59:59.999Z';
const afterMidnight = '2026-01-22T21:00:00.000Z';
const planClockExpression = /statement_timestamp\(\)(?= AT TIME ZONE 'Europe\/Istanbul')/;

function setPlanClock(pool, now = () => beforeMidnight) {
  // Substitute only the clock input. PostgreSQL still resolves the Istanbul date and runs every write.
  pool.on('connect', (client) => {
    const query = client.query.bind(client);
    client.query = (sql, ...args) => {
      if (typeof sql === 'string' && planClockExpression.test(sql)) {
        return query(sql.replace(planClockExpression, '$1::timestamptz'), [now()]);
      }
      return query(sql, ...args);
    };
  });
}

async function deleteCheckIns(admin, users) {
  await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
    (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [users]);
}

function api(base, caller) {
  return async (method, path, body) => {
    const headers = { Authorization: `Bearer ${caller}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    return { status: response.status, cacheControl: response.headers.get('cache-control'), body: await response.json() };
  };
}

async function fixturePlan(pool, userId, clientRequestId) {
  const { plan } = await savePlan(pool, userId, {
    clientRequestId, title: 'Fixture plan', days: Array.from({ length: 21 }, (_, index) => ({
      dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
    })),
  });
  return plan.id;
}

function expectStatus(result, status, code) {
  assert.equal(result.status, status, JSON.stringify(result.body));
  assert.equal(result.cacheControl, 'no-store');
  if (code) assert.equal(result.body.error.code, code);
  return result.body;
}

test('G16 stores only today and reads owned Yes, No and unanswered history', async (t) => {
  const { alice, bob, admin, pool, base } = await accountFixture(t, 'g16-history', deleteCheckIns);
  setPlanClock(pool);
  const request = api(base, alice);
  const other = api(base, bob);
  const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
  const { userId: otherId } = expectStatus(await other('POST', '/auth/bootstrap'), 200);
  const currentId = await fixturePlan(pool, userId, 'current');
  const foreign = await fixturePlan(pool, otherId, 'foreign');
  expectStatus(await other('POST', `/plans/${foreign}/activate`), 200);
  expectStatus(await request('PUT', '/check-ins/today', { followedPlan: true }), 409, 'CHECK_IN_NO_PLAN');

  const oldId = await fixturePlan(pool, userId, 'historical');
  const now = Date.parse(beforeMidnight);
  const dateAt = (offset) => istanbulCalendarDate(new Date(now + offset * dayMs));
  const past = dateAt(-22);
  const today = dateAt(0);
  const tomorrow = dateAt(1);
  const range = `/check-ins?from=${past}&to=${tomorrow}`;
  await admin.query(`UPDATE public.nutrition_plans SET status = 'archived', start_date = $2,
    active_from = $2, active_until = $3 WHERE id = $1`, [oldId, dateAt(-25), dateAt(-21)]);
  await admin.query(`UPDATE public.nutrition_plans SET status = 'active', start_date = $2,
    active_from = $2 WHERE id = $1`, [currentId, dateAt(-21)]);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 4, true)`, [userId, oldId, past]);

  for (const checkDate of [past, today, tomorrow]) {
    expectStatus(await request('PUT', '/check-ins/today', { checkDate, followedPlan: false }), 422, 'VALIDATION_FAILED');
  }
  expectStatus(await request('PUT', `/check-ins/today?checkDate=${tomorrow}`, { followedPlan: true }), 422);
  expectStatus(await request('PUT', '/check-ins/today', { followedPlan: 'false' }), 422);
  expectStatus(await request('PUT', '/check-ins/today', { followedPlan: false, userId: otherId }), 422);

  const unanswered = (checkDate) => ({ checkDate, planId: null, planDayNumber: null, followedPlan: null });
  const readBefore = expectStatus(await request('GET', range), 200).checkIns;
  assert.equal(readBefore.length, 24);
  assert.deepEqual(readBefore[0], { checkDate: past, planId: oldId, planDayNumber: 4, followedPlan: true });
  assert.deepEqual(readBefore.at(-2), unanswered(today));

  for (const followedPlan of [true, false, false]) {
    const { checkIn } = expectStatus(await request('PUT', '/check-ins/today', { followedPlan }), 200);
    assert.deepEqual(checkIn, { checkDate: today, planId: currentId, planDayNumber: 1, followedPlan });
  }
  const readAfter = expectStatus(await request('GET', range), 200).checkIns;
  assert.deepEqual(readAfter.slice(0, -2), readBefore.slice(0, -2));
  assert.deepEqual(readAfter.at(-2), { checkDate: today, planId: currentId, planDayNumber: 1, followedPlan: false });
  assert.deepEqual(readAfter.at(-1), unanswered(tomorrow));
  const { checkIns: foreignHistory } = expectStatus(await other('GET', range), 200);
  assert.ok(foreignHistory.every((entry) => entry.followedPlan === null && entry.planId === null));
  const { rowCount } = await admin.query('SELECT 1 FROM public.plan_check_ins WHERE user_id = $1', [userId]);
  assert.equal(rowCount, 2);
});

async function waitForOwnerLock(admin, blockers) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const { rows: [waiter] } = await admin.query(`SELECT pid FROM pg_stat_activity
      WHERE query = 'SELECT id FROM public.app_users WHERE id = $1 FOR NO KEY UPDATE'
        AND pg_blocking_pids(pid) && $1::int[] AND NOT (pid = ANY($1::int[]))`, [blockers]);
    if (waiter) return waiter.pid;
    await delay(20);
  }
  assert.fail('The request did not queue on the shared PostgreSQL owner lock');
}

test('G16 serializes check-in and history dates as ISO in a non-ISO session', async (t) => {
  const { alice, admin, pool, base } = await accountFixture(t, 'g16-date-style', deleteCheckIns, {
    dateStyle: 'SQL,DMY',
  });
  setPlanClock(pool);
  const { rows: [{ dateStyle }] } = await pool.query('SELECT current_setting(\'DateStyle\') AS "dateStyle"');
  assert.equal(dateStyle, 'SQL, DMY');

  const request = api(base, alice);
  const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
  const planId = await fixturePlan(pool, userId, 'date-style');
  expectStatus(await request('POST', `/plans/${planId}/activate`), 200);

  const { checkIn } = expectStatus(await request('PUT', '/check-ins/today', { followedPlan: false }), 200);
  const { rows: [{ date, nextDate }] } = await admin.query(
    `SELECT to_char(check_date, 'YYYY-MM-DD') AS date, to_char(check_date + 1, 'YYYY-MM-DD') AS "nextDate"
     FROM public.plan_check_ins WHERE user_id = $1`, [userId],
  );
  const { checkIns } = expectStatus(await request('GET', `/check-ins?from=${date}&to=${nextDate}`), 200);
  assert.deepEqual({ written: checkIn.checkDate, history: checkIns.map(({ checkDate }) => checkDate) }, {
    written: date,
    history: [date, nextDate],
  });
});

test('G21 rejects stale plan and Istanbul date preconditions without writing a check-in', async (t) => {
  const { alice, admin, pool, base } = await accountFixture(t, 'g21-stale-check-in', deleteCheckIns, {
    dateStyle: 'SQL,DMY',
  });
  let now = beforeMidnight;
  setPlanClock(pool, () => now);
  const request = api(base, alice);
  const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
  const oldPlan = await fixturePlan(pool, userId, 'old');
  const newPlan = await fixturePlan(pool, userId, 'new');
  const activate = (planId) => request('POST', `/plans/${planId}/activate`);
  const answer = (planId, checkDate) => request('PUT', '/check-ins/today', {
    followedPlan: true,
    expected: { planId, checkDate },
  });
  expectStatus(await activate(oldPlan), 200);
  expectStatus(await activate(newPlan), 200);
  expectStatus(await answer(oldPlan, '2026-01-22'), 409, 'CHECK_IN_CONTEXT_CHANGED');

  now = afterMidnight;
  expectStatus(await answer(newPlan, '2026-01-22'), 409, 'CHECK_IN_CONTEXT_CHANGED');
  const { rowCount } = await admin.query('SELECT 1 FROM public.plan_check_ins WHERE user_id = $1', [userId]);
  assert.equal(rowCount, 0);

  const { checkIn } = expectStatus(await answer(newPlan, '2026-01-23'), 200);
  assert.deepEqual(checkIn, { checkDate: '2026-01-23', planId: newPlan, planDayNumber: 2, followedPlan: true });
});

test('G16 applies the new Istanbul date to check-ins and activation at midnight', async (t) => {
  const { alice, pool, base } = await accountFixture(t, 'g16-rollover', deleteCheckIns);
  let instant = beforeMidnight;
  setPlanClock(pool, () => instant);
  const request = api(base, alice);
  const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
  const previousId = await fixturePlan(pool, userId, 'previous');
  const replacementId = await fixturePlan(pool, userId, 'replacement');
  expectStatus(await request('POST', `/plans/${previousId}/activate`), 200);

  const { checkIn: previous } = expectStatus(await request('PUT', '/check-ins/today', { followedPlan: true }), 200);
  assert.deepEqual(previous, {
    checkDate: '2026-01-22', planId: previousId, planDayNumber: 1, followedPlan: true,
  });
  // After a same-day check-in, the replacement is activated for the next Istanbul day.
  const { plan: replacement } = expectStatus(await request('POST', `/plans/${replacementId}/activate`), 200);
  assert.equal(replacement.activeFrom, '2026-01-23');

  instant = afterMidnight;
  const { checkIn: next } = expectStatus(await request('PUT', '/check-ins/today', { followedPlan: false }), 200);
  assert.deepEqual(next, {
    checkDate: '2026-01-23', planId: replacementId, planDayNumber: 1, followedPlan: false,
  });
  const history = await request('GET', '/check-ins?from=2026-01-22&to=2026-01-23');
  assert.deepEqual(expectStatus(history, 200).checkIns, [previous, next]);
});

test('G16 returns CHECK_IN_PLAN_CHANGED and preserves the original row for an overlapping plan', async (t) => {
  const { alice, admin, pool, base } = await accountFixture(t, 'g16-overlap', deleteCheckIns);
  setPlanClock(pool);
  const request = api(base, alice);
  const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
  const archivedId = await fixturePlan(pool, userId, 'historical');
  const currentId = await fixturePlan(pool, userId, 'current');
  expectStatus(await request('POST', `/plans/${currentId}/activate`), 200);

  // An imported historical plan can overlap the newer effective plan for the same date.
  await admin.query(`UPDATE public.nutrition_plans SET status = 'archived', start_date = '2026-01-21',
    active_from = '2026-01-21', active_until = '2026-01-23' WHERE id = $1`, [archivedId]);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, '2026-01-22', 2, true)`, [userId, archivedId]);

  const storedRows = async () => (await admin.query('SELECT * FROM public.plan_check_ins WHERE user_id = $1', [userId])).rows;
  const original = await storedRows();
  assert.equal(original.length, 1);
  const updated = await request('PUT', '/check-ins/today', { followedPlan: false });
  expectStatus(updated, 409, 'CHECK_IN_PLAN_CHANGED');
  assert.deepEqual(await storedRows(), original);

  const history = await request('GET', '/check-ins?from=2026-01-22&to=2026-01-22');
  assert.deepEqual(expectStatus(history, 200).checkIns, [{
    checkDate: '2026-01-22', planId: archivedId, planDayNumber: 2, followedPlan: true,
  }]);
});

for (const firstOperation of ['check-in', 'activation']) {
  test(`G16 serializes a check-in racing activation with ${firstOperation} first`, async (t) => {
    const { alice, admin, pool, base } = await accountFixture(t, 'g16-race', deleteCheckIns);
    setPlanClock(pool);
    const request = api(base, alice);
    const { userId } = expectStatus(await request('POST', '/auth/bootstrap'), 200);
    const oldId = await fixturePlan(pool, userId, 'old');
    const replacementId = await fixturePlan(pool, userId, 'replacement');
    const activate = (id) => request('POST', `/plans/${id}/activate`);
    const initial = expectStatus(await activate(oldId), 200).plan;
    const operations = {
      'check-in': () => request('PUT', '/check-ins/today', { followedPlan: false }),
      activation: () => activate(replacementId),
    };
    const secondOperation = firstOperation === 'check-in' ? 'activation' : 'check-in';
    const lock = await admin.connect();
    const pending = [];
    try {
      await lock.query('BEGIN');
      await lock.query('SELECT id FROM public.app_users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
      pending.push(operations[firstOperation]());
      const firstPid = await waitForOwnerLock(admin, [lock.processID]);
      pending.push(operations[secondOperation]());
      await waitForOwnerLock(admin, [lock.processID, firstPid]);
    } finally {
      await lock.query('ROLLBACK').finally(() => lock.release());
      await Promise.allSettled(pending);
    }

    const results = Object.fromEntries([[firstOperation, await pending[0]], [secondOperation, await pending[1]]]);
    const { checkIn } = expectStatus(results['check-in'], 200);
    const checkInFirst = firstOperation === 'check-in';
    // Activation always succeeds. After an earlier check-in, the replacement starts the next day
    // and today's answer stays with the plan that applied when it was recorded.
    const { plan: activated } = expectStatus(results.activation, 200);
    assert.equal(activated.activeFrom === initial.activeFrom, !checkInFirst);
    const checkedId = checkInFirst ? oldId : replacementId;
    assert.deepEqual(checkIn, {
      checkDate: initial.activeFrom, planId: checkedId, planDayNumber: 1, followedPlan: false,
    });
    const { rows } = await admin.query(`SELECT plan_id::text AS "planId", followed_plan AS "followedPlan"
      FROM public.plan_check_ins WHERE user_id = $1`, [userId]);
    assert.deepEqual(rows, [{ planId: checkedId, followedPlan: false }]);
    const { rows: [active] } = await admin.query(`SELECT id::text AS id FROM public.nutrition_plans
      WHERE user_id = $1 AND status = 'active'`, [userId]);
    assert.equal(active.id, replacementId);
  });
}

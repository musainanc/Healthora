import assert from 'node:assert/strict';
import { test } from 'node:test';
import apiContract from '../../../tests/fixtures/api-contract.json' with { type: 'json' };
import { accountFixture } from '../../integration-tests/account-fixture.js';
import { savePlan } from '../../src/repositories/plans.repository.js';

function api(base, token) {
  return async (path, { method = 'GET', body, status = 200 } = {}) => {
    const headers = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return result;
  };
}

async function clearCheckIns(admin, users) {
  await admin.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
    (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [users]);
}

async function saveFixturePlan(pool, userId, title) {
  const { plan } = await savePlan(pool, userId, {
    clientRequestId: title,
    title,
    days: Array.from({ length: 21 }, (_, index) => ({
      dayNumber: index + 1,
      calorieTargetKcal: 2000 + index,
      proteinTargetG: 90,
      meals: [
        { mealType: 'breakfast', title: `${title} breakfast ${index + 1}`, caloriesKcal: 400.25, proteinG: 20, carbsG: 42, fatG: 0 },
        { mealType: 'snack', title: `${title} snack` },
      ],
    })),
  });
  return plan;
}

async function markActive(admin, id) {
  await admin.query(`UPDATE public.nutrition_plans SET status = 'active',
    start_date = '2026-12-11', active_from = '2026-12-11' WHERE id = $1`, [id]);
}

function useFixedClock(pool, readInstant) {
  pool.on('connect', (client) => {
    const query = client.query.bind(client);
    client.query = (statement, ...args) => {
      if (statement?.text?.startsWith('WITH RECURSIVE today AS')) {
        // Keep PostgreSQL's timezone and date arithmetic while fixing the input instant.
        return query({
          text: statement.text.replace(
            /statement_timestamp\(\)(?= AT TIME ZONE 'Europe\/Istanbul')/, '$2::timestamptz',
          ),
          values: [...statement.values, readInstant()],
        }, ...args);
      }
      return query(statement, ...args);
    };
  });
}

const noMetrics = {
  currentWeightKg: null,
  bmi: null,
  bmrKcalPerDay: null,
  maintenanceKcalPerDay: null,
  targetKcalPerDay: null,
};

test('G23 uses only caller data and keeps missing dashboard fields explicit', async (t) => {
  const { alice, bob, admin, pool, base } = await accountFixture(t, 'g23-empty', clearCheckIns);
  const [{ timestamp, date }] = apiContract.istanbulMidnight;
  useFixedClock(pool, () => timestamp);
  const request = api(base, alice);
  const other = api(base, bob);
  const { userId } = await request('/auth/bootstrap', { method: 'POST' });
  const { userId: foreignId } = await other('/auth/bootstrap', { method: 'POST' });
  await other('/profile', { method: 'PUT', body: { heightCm: 165, goalType: 'maintenance' } });
  await other('/weights', { method: 'POST', status: 201, body: { weightKg: 62 } });
  const saved = await saveFixturePlan(pool, userId, 'Saved plan');
  const foreign = await saveFixturePlan(pool, foreignId, 'Foreign plan');
  await markActive(admin, foreign.id);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 21, true)`, [foreignId, foreign.id, date]);
  const foreignDashboard = await other('/dashboard');
  assert.equal(foreignDashboard.activePlan.id, foreign.id);
  assert.equal(foreignDashboard.adherence.streakCount, 1);
  assert.deepEqual(foreignDashboard.adherence.history.at(-1), {
    date, planId: foreign.id, dayNumber: 21, followedPlan: true,
  });

  const path = `/dashboard?userId=${foreignId}&planId=${foreign.id}&checkDate=2020-01-01`;
  const empty = {
    profile: null,
    onboardingComplete: false,
    latestWeight: null,
    metrics: noMetrics,
    goal: null,
    activePlan: null,
    today: {
      date, planId: null, dayNumber: null, calorieTargetKcal: null,
      proteinTargetG: null, followedPlan: null, meals: [],
    },
    adherence: { checkDate: date, todayStatus: 'unanswered', streakCount: 0 },
  };
  const { history, ...emptyAdherence } = (await request(path)).adherence;
  assert.deepEqual(emptyAdherence, empty.adherence);
  assert.equal(history.length, 21);
  assert.deepEqual(history[0], { date: '2026-12-11', planId: null, dayNumber: null, followedPlan: null });
  assert.deepEqual(history.at(-1), { date, planId: null, dayNumber: null, followedPlan: null });
  empty.adherence.history = history;
  assert.deepEqual(await request(path), empty);

  const { weight } = await request('/weights', {
    method: 'POST', status: 201, body: { weightKg: 72.5, measuredAt: '2025-12-31T21:00:00Z' },
  });
  assert.deepEqual(await request(path), {
    ...empty, latestWeight: weight, metrics: { ...noMetrics, currentWeightKg: 72.5 },
  });

  await request(`/weights/${weight.id}`, { method: 'DELETE' });
  const { profile } = await request('/profile', {
    method: 'PUT', body: { heightCm: 180, goalType: 'weight_loss' },
  });
  await markActive(admin, saved.id);
  const noMeasurement = await request(path);
  assert.equal(noMeasurement.onboardingComplete, true);
  assert.deepEqual(noMeasurement.profile, profile);
  assert.deepEqual(noMeasurement.metrics, noMetrics);
  assert.equal(noMeasurement.latestWeight, null);
  assert.deepEqual(noMeasurement.goal, {
    goalType: 'weight_loss', targetWeightKg: null, goalStartedAt: profile.goalStartedAt,
    goalStartWeightKg: null, weightChangeKg: null, remainingWeightKg: null, goalReached: null,
  });
  assert.equal(noMeasurement.activePlan.id, saved.id);
  assert.equal(noMeasurement.today.followedPlan, null);
  assert.deepEqual(noMeasurement.adherence.history.at(-1), {
    date, planId: saved.id, dayNumber: 21, followedPlan: null,
  });
  assert.equal(noMeasurement.adherence.streakCount, 0);
});

test('G23 composes a full plan day, check-in and metrics across Istanbul midnight on day 22', async (t) => {
  const { alice, admin, pool, base } = await accountFixture(t, 'g23-cycle', clearCheckIns, { dateStyle: 'SQL,DMY' });
  const [before, after] = apiContract.istanbulMidnight;
  let instant = before.timestamp;
  useFixedClock(pool, () => instant);
  const request = api(base, alice);
  const { userId } = await request('/auth/bootstrap', { method: 'POST' });
  const addWeight = (weightKg, measuredAt) => request('/weights', {
    method: 'POST', status: 201, body: { weightKg, measuredAt },
  });
  await addWeight(83, '2020-02-01T12:00:00Z');
  const { profile } = await request('/profile', {
    method: 'PUT',
    body: {
      birthDate: '2009-01-01', heightCm: 180, sexForCalculation: 'male',
      activityLevel: 'sedentary', goalType: 'weight_loss', targetWeightKg: 75,
    },
  });
  const { weight } = await addWeight(80, '2020-02-02T12:00:00Z');
  await addWeight(81, '2020-01-01T12:00:00Z');
  const plan = await saveFixturePlan(pool, userId, 'Current plan');
  await markActive(admin, plan.id);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, '2026-12-30', 20, true), ($1, $2, '2026-12-31', 21, true)`, [userId, plan.id]);

  const finalCycleDay = await request('/dashboard');
  assert.deepEqual(finalCycleDay.profile, profile);
  assert.deepEqual(finalCycleDay.latestWeight, weight);
  assert.deepEqual(finalCycleDay.metrics, { ...noMetrics, currentWeightKg: 80, bmi: 24.69 });
  assert.deepEqual(finalCycleDay.goal, {
    goalType: 'weight_loss', targetWeightKg: 75, goalStartedAt: profile.goalStartedAt,
    goalStartWeightKg: 83, weightChangeKg: -3, remainingWeightKg: 5, goalReached: false,
  });
  assert.deepEqual(finalCycleDay.activePlan, {
    ...plan, status: 'active', startDate: '2026-12-11', activeFrom: '2026-12-11',
  });
  assert.deepEqual(finalCycleDay.today, {
    date: before.date, planId: plan.id, dayNumber: 21, calorieTargetKcal: 2020, proteinTargetG: 90,
    followedPlan: true,
    meals: [
      {
        mealType: 'breakfast', title: 'Current plan breakfast 21', description: null,
        portionDescription: null, caloriesKcal: 400.25, proteinG: 20, carbsG: 42, fatG: 0,
      },
      {
        mealType: 'snack', title: 'Current plan snack', description: null, portionDescription: null,
        caloriesKcal: null, proteinG: null, carbsG: null, fatG: null,
      },
    ],
  });
  const { history, ...finalAdherence } = finalCycleDay.adherence;
  assert.deepEqual(finalAdherence, { checkDate: before.date, todayStatus: 'yes', streakCount: 2 });
  assert.equal(history.length, 21);
  assert.deepEqual(history[0], { date: '2026-12-11', planId: plan.id, dayNumber: 1, followedPlan: null });
  assert.deepEqual(history.at(-1), { date: before.date, planId: plan.id, dayNumber: 21, followedPlan: true });

  instant = after.timestamp;
  const repeatedDay = await request('/dashboard');
  assert.deepEqual(repeatedDay.metrics, {
    currentWeightKg: 80, bmi: 24.69, bmrKcalPerDay: 1840, maintenanceKcalPerDay: 2208, targetKcalPerDay: 1766,
  });
  assert.equal(repeatedDay.today.date, after.date);
  assert.equal(repeatedDay.today.dayNumber, 1);
  assert.equal(repeatedDay.today.meals[0].title, 'Current plan breakfast 1');
  assert.equal(repeatedDay.today.followedPlan, null);
  assert.deepEqual(repeatedDay.adherence, {
    checkDate: after.date, todayStatus: 'unanswered', streakCount: 2,
    history: [...history.slice(1), { date: after.date, planId: plan.id, dayNumber: 1, followedPlan: null }],
  });

  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 1, false)`, [userId, plan.id, after.date]);
  const declined = await request('/dashboard');
  assert.equal(declined.today.followedPlan, false);
  assert.deepEqual(declined.adherence, {
    checkDate: after.date, todayStatus: 'no', streakCount: 0,
    history: [...history.slice(1), { date: after.date, planId: plan.id, dayNumber: 1, followedPlan: false }],
  });
});

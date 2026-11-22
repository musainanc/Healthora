import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { localTestConnectionString } from './local-database.js';

async function profileFixture(t) {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const suffix = randomUUID();
  const alice = `profile-alice-${suffix}`;
  const bob = `profile-bob-${suffix}`;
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
      await admin.query('DELETE FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [[alice, bob]]);
    } finally {
      await Promise.all([pool.end(), admin.end()]);
    }
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;

  async function request(caller, path, { method = 'GET', body, expectedStatus = 200 } = {}) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const payload = await response.json();
    assert.equal(response.status, expectedStatus, `${method} ${path}: ${JSON.stringify(payload)}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return payload;
  }

  async function addWeight(caller, weightKg, measuredAt) {
    const { weight } = await request(caller, '/weights', {
      method: 'POST', body: { weightKg, measuredAt }, expectedStatus: 201,
    });
    assert.match(weight.id, /^[1-9]\d*$/);
    return weight;
  }

  return { alice, bob, admin, pool, request, addWeight };
}

test('H3 persists profiles and weight history with deterministic ordering and owner isolation', async (t) => {
  const { alice, bob, admin, pool, request, addWeight } = await profileFixture(t);
  const { emptyProfile, emptyWeights, profileInput } = apiContract.profileWeights;
  assert.deepEqual(await request(alice, '/profile', { expectedStatus: 404 }), apiContract.responses.notFound.body);
  const { userId: aliceId } = await request(alice, '/auth/bootstrap', { method: 'POST' });
  const { userId: bobId } = await request(bob, '/auth/bootstrap', { method: 'POST' });
  assert.deepEqual(await request(alice, '/profile'), emptyProfile);
  assert.deepEqual(await request(alice, '/weights'), emptyWeights);

  const morning = await addWeight(alice, 72.5, '2025-12-31T08:00:00+03:00');
  const evening = await addWeight(alice, 71.25, '2025-12-31T20:00:00+03:00');
  const historical = await addWeight(alice, 75, '2025-12-29T10:00:00Z');
  const other = await addWeight(bob, 65);
  assert.ok(Number.isFinite(Date.parse(other.measuredAt)));
  assert.equal(morning.measuredAt, '2025-12-31T05:00:00.000Z');
  assert.deepEqual(await request(alice, '/profile'), {
    profile: null, onboardingComplete: false, currentWeightKg: 71.25,
  });

  const saved = await request(alice, `/profile?userId=${bobId}`, { method: 'PUT', body: profileInput });
  assert.deepEqual(saved, {
    profile: {
      userId: aliceId, ...profileInput, goalStartedAt: saved.profile.goalStartedAt,
      goalStartWeightKg: 71.25, updatedAt: saved.profile.updatedAt,
    },
    onboardingComplete: true, currentWeightKg: 71.25,
  });
  assert.ok(Number.isFinite(Date.parse(saved.profile.goalStartedAt)));
  assert.deepEqual(await request(alice, '/profile'), saved);
  assert.deepEqual(await request(bob, `/profile?userId=${aliceId}`), {
    profile: null, onboardingComplete: false, currentWeightKg: 65,
  });
  assert.deepEqual(await request(alice, `/weights?userId=${bobId}`), {
    measurements: [historical, morning, evening], currentWeightKg: 71.25,
  });
  assert.deepEqual(await request(bob, '/weights'), { measurements: [other], currentWeightKg: 65 });

  const { weight: corrected } = await request(alice, `/weights/${historical.id}`, {
    method: 'PATCH', body: { measuredAt: '2026-01-02T10:00:00Z' },
  });
  assert.equal(corrected.weightKg, historical.weightKg);
  assert.equal(corrected.createdAt, historical.createdAt);
  assert.equal((await request(alice, '/profile')).currentWeightKg, 75);
  const { weight: correctedValue } = await request(alice, `/weights/${historical.id}`, {
    method: 'PATCH', body: { weightKg: 74.5 },
  });
  assert.equal(correctedValue.measuredAt, corrected.measuredAt);
  assert.equal((await request(alice, '/profile')).currentWeightKg, 74.5);
  const repeated = await request(alice, '/profile', { method: 'PUT', body: profileInput });
  assert.equal(repeated.profile.goalStartedAt, saved.profile.goalStartedAt);
  assert.equal(repeated.profile.goalStartWeightKg, 71.25);
  const changed = await request(alice, '/profile', {
    method: 'PUT', body: { ...profileInput, targetWeightKg: 67 },
  });
  assert.equal(changed.profile.goalStartWeightKg, 74.5);
  assert.deepEqual(await request(alice, `/weights/${corrected.id}`, { method: 'DELETE' }), { id: corrected.id });
  assert.equal((await request(alice, '/weights')).currentWeightKg, evening.weightKg);

  for (const path of [`/weights/${other.id}`, `/weights/${corrected.id}`]) {
    for (const method of ['PATCH', 'DELETE']) {
      const body = method === 'PATCH' ? { weightKg: 50 } : undefined;
      assert.deepEqual(await request(alice, path, { method, body, expectedStatus: 404 }), apiContract.responses.notFound.body);
    }
  }
  assert.deepEqual(await request(bob, '/weights'), { measurements: [other], currentWeightKg: 65 });
  const cleared = await request(alice, '/profile', { method: 'PUT', body: {} });
  assert.equal(cleared.profile.birthDate, null);
  assert.equal(cleared.profile.goalStartedAt, null);
  assert.equal(cleared.profile.goalStartWeightKg, null);

  await admin.query(
    `INSERT INTO public.weight_measurements (id, user_id, weight_kg, measured_at, created_at)
       OVERRIDING SYSTEM VALUE VALUES
       (9007199254740992, $1, 70, '2026-01-03T10:00:00Z', '2026-01-03T12:00:00Z'),
       (9007199254740993, $1, 69, '2026-01-03T10:00:00Z', '2026-01-03T12:00:00Z'),
       (9007199254740994, $1, 68, '2026-01-03T10:00:00Z', '2026-01-03T11:00:00Z')`,
    [aliceId],
  );
  const tied = await request(alice, '/weights');
  assert.deepEqual(tied.measurements.slice(-3).map(({ id }) => id), [
    '9007199254740994', '9007199254740992', '9007199254740993',
  ]);
  assert.equal(tied.currentWeightKg, 69);
  assert.equal((await request(alice, '/profile')).currentWeightKg, 69);

  for (const body of [{ weightKg: -1 }, { weightKg: 80, measuredAt: '2999-01-01T00:00:00Z' }]) {
    const invalid = await request(alice, '/weights', { method: 'POST', body, expectedStatus: 422 });
    assert.equal(invalid.error.code, 'VALIDATION_FAILED');
  }
  const badRows = [
    [-1, '2025-12-31T00:00:00Z', 'weight_measurements_weight_kg_check'],
    [80, '2999-01-01T00:00:00Z', 'weight_measurements_measured_at_check'],
  ];
  for (const [kg, date, constraint] of badRows) {
    await assert.rejects(pool.query(
      'INSERT INTO public.weight_measurements (user_id, weight_kg, measured_at) VALUES ($1, $2, $3)',
      [aliceId, kg, date],
    ), { code: '23514', constraint });
  }
  assert.deepEqual(await request(alice, '/weights'), tied);
});

test('H4 saves goal metadata, recomputes owned metrics and leaves the published plan intact', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T21:00:00Z') });
  const { alice, bob, pool, request, addWeight } = await profileFixture(t);
  const { userId: aliceId } = await request(alice, '/auth/bootstrap', { method: 'POST' });
  const { userId: bobId } = await request(bob, '/auth/bootstrap', { method: 'POST' });
  const setGoal = (caller, body, query = '', expectedStatus = 200) => request(caller, '/profile/goal' + query, {
    method: 'PUT', body, expectedStatus,
  });
  const empty = {
    currentWeightKg: null, bmi: null, bmrKcalPerDay: null, maintenanceKcalPerDay: null, targetKcalPerDay: null,
  };
  const loss = { goalType: 'weight_loss', targetWeightKg: 75 };
  assert.deepEqual(await request(alice, '/metrics'), empty);
  assert.deepEqual(await setGoal(alice, loss, '', 404), apiContract.responses.notFound.body);
  assert.deepEqual(await request(alice, '/profile'), apiContract.profileWeights.emptyProfile);
  await addWeight(bob, 68, '2025-12-31T08:00:00Z');
  assert.deepEqual(await request(bob, '/metrics'), { ...empty, currentWeightKg: 68 });

  const profile = {
    birthDate: '2001-11-19', heightCm: 180, sexForCalculation: 'male',
    activityLevel: 'sedentary', dietaryPreferences: { avoid: ['synthetic ingredient'] },
  };
  await request(alice, '/profile', { method: 'PUT', body: profile });
  await request(bob, '/profile', { method: 'PUT', body: { heightCm: 170 } });
  const noWeightGoal = await setGoal(alice, loss);
  assert.equal(noWeightGoal.profile.goalStartWeightKg, null);
  assert.ok(Number.isFinite(Date.parse(noWeightGoal.profile.goalStartedAt)));
  await addWeight(alice, 80, '2025-12-31T08:00:00Z');
  await addWeight(alice, 90, '2025-12-30T08:00:00Z');
  assert.equal((await setGoal(alice, loss)).profile.goalStartWeightKg, null);

  const { rows: [{ planId }] } = await pool.query(
    `WITH plan AS (
       INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id, generation_context)
       VALUES ($1, 'Synthetic plan', 'saved', 'h4-plan', '{"bmrKcalPerDay":1805}')
       RETURNING id
     ), days AS (
       INSERT INTO public.plan_days (plan_id, day_number, calorie_target)
       SELECT plan.id, day.number, 1916 FROM plan CROSS JOIN generate_series(1, 21) AS day(number)
       RETURNING id, plan_id
     )
     INSERT INTO public.plan_meals (plan_day_id, meal_type, title)
     SELECT id, 'breakfast', 'Synthetic breakfast' FROM days
     RETURNING (SELECT id::text FROM plan) AS "planId"`,
    [aliceId],
  );
  await pool.query(
    `UPDATE public.nutrition_plans SET status = 'active', start_date = '2026-01-01', active_from = '2026-01-01'
     WHERE id = $1 AND user_id = $2`, [planId, aliceId],
  );
  const planSnapshot = async () => (await pool.query(
    `SELECT to_jsonb(p) AS plan, to_jsonb(d) AS day, to_jsonb(m) AS meal
     FROM public.nutrition_plans AS p
     JOIN public.plan_days AS d ON d.plan_id = p.id
     JOIN public.plan_meals AS m ON m.plan_day_id = d.id
     WHERE p.user_id = $1 ORDER BY p.id, d.day_number, m.id`, [aliceId],
  )).rows;
  const before = await planSnapshot();
  assert.equal(before.length, 21);
  assert.deepEqual(await request(alice, `/metrics?userId=${bobId}`), {
    currentWeightKg: 80, bmi: 24.69, bmrKcalPerDay: 1805, maintenanceKcalPerDay: 2166, targetKcalPerDay: 1916,
  });

  const newest = await addWeight(alice, 81, '2026-01-02T08:00:00Z');
  assert.deepEqual(await request(alice, '/metrics'), {
    currentWeightKg: 81, bmi: 25, bmrKcalPerDay: 1815, maintenanceKcalPerDay: 2178, targetKcalPerDay: 1928,
  });
  const goal = { goalType: 'weight_gain', targetWeightKg: 84 };
  const changed = await setGoal(alice, goal, `?userId=${bobId}`);
  assert.deepEqual(changed, {
    onboardingComplete: true, currentWeightKg: 81,
    profile: {
      userId: aliceId, ...profile, ...goal, goalStartWeightKg: 81,
      goalStartedAt: changed.profile.goalStartedAt, updatedAt: changed.profile.updatedAt,
    },
  });
  assert.ok(Date.parse(changed.profile.goalStartedAt) > Date.parse(noWeightGoal.profile.goalStartedAt));
  assert.equal((await request(alice, '/metrics')).targetKcalPerDay, 2428);
  assert.equal((await request(bob, '/profile')).profile.goalType, null);
  assert.deepEqual(await request(bob, `/metrics?userId=${aliceId}`), { ...empty, currentWeightKg: 68, bmi: 23.53 });

  await request(alice, `/weights/${newest.id}`, { method: 'PATCH', body: { weightKg: 84 } });
  assert.equal((await request(alice, '/metrics')).targetKcalPerDay, null);
  const replay = await setGoal(alice, goal);
  assert.equal(replay.profile.goalStartedAt, changed.profile.goalStartedAt);
  assert.equal(replay.profile.goalStartWeightKg, 81);
  await request(alice, `/weights/${newest.id}`, { method: 'DELETE' });
  assert.equal((await request(alice, '/metrics')).currentWeightKg, 80);
  assert.equal((await request(alice, '/metrics')).targetKcalPerDay, 2416);

  const cleared = await setGoal(alice, {});
  assert.equal(cleared.profile.goalType, null);
  assert.equal(cleared.profile.targetWeightKg, null);
  assert.equal(cleared.profile.goalStartedAt, null);
  assert.equal(cleared.profile.goalStartWeightKg, null);
  assert.equal((await request(alice, '/metrics')).targetKcalPerDay, null);
  await pool.query(
    'UPDATE public.user_profiles SET goal_start_weight_kg = 81, goal_started_at = NOW() WHERE user_id = $1',
    [aliceId],
  );
  const clearedLegacyMetadata = await setGoal(alice, { goalType: null, targetWeightKg: null });
  assert.equal(clearedLegacyMetadata.profile.goalStartedAt, null);
  assert.equal(clearedLegacyMetadata.profile.goalStartWeightKg, null);
  assert.deepEqual(await planSnapshot(), before);
});

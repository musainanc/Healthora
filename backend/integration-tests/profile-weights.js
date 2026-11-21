import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { localTestConnectionString } from './local-database.js';

test('H3 persists profiles and weight history with deterministic ordering and owner isolation', async (t) => {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const suffix = randomUUID();
  const alice = `g08-alice-${suffix}`;
  const bob = `g08-bob-${suffix}`;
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

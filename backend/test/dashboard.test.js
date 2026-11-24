import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';

async function dashboardRequest(t, pool) {
  const verifyIdToken = async (token) => {
    if (token === 'valid') return { uid: 'synthetic-owner' };
    throw Object.assign(new Error('Synthetic token failure'), {
      code: token === 'expired' ? 'auth/id-token-expired' : 'auth/invalid-id-token',
    });
  };
  const server = createApp({ allowedOrigins: [], pool, verifyIdToken }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}${apiContract.basePath}/dashboard`;
  return (token) => fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

test('dashboard requires valid Firebase authentication and a bootstrapped account', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const request = await dashboardRequest(t, { query });

  for (const token of [undefined, 'invalid', 'expired', 'valid']) {
    const expected = token === 'valid' ? apiContract.responses.notFound : apiContract.responses.unauthorized;
    const response = await request(token);
    assert.equal(response.status, expected.status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    if (response.status === 401) assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    assert.deepEqual(await response.json(), expected.body);
  }
  assert.equal(query.mock.callCount(), 1);
  assert.deepEqual(query.mock.calls[0].arguments[0].values, ['synthetic-owner']);
});

test('dashboard hides database errors and rolls back and releases the connection', async (t) => {
  const owner = { id: '9007199254740993' };
  const query = t.mock.fn(async (statement) => {
    if (typeof statement === 'string') return {};
    throw new Error('Synthetic private database details');
  });
  const release = t.mock.fn();
  const request = await dashboardRequest(t, {
    query: async () => ({ rows: [owner] }),
    connect: async () => ({ query, release }),
  });
  const response = await request('valid');

  assert.equal(response.status, 500);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', details: null },
  });
  assert.equal(query.mock.calls[0].arguments[0], 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  assert.deepEqual(query.mock.calls[1].arguments[0].values, [owner.id]);
  assert.equal(query.mock.calls.at(-1).arguments[0], 'ROLLBACK');
  assert.equal(release.mock.callCount(), 1);
  assert.deepEqual(release.mock.calls[0].arguments, [false]);
});

test('dashboard reads the authenticated owner and commits one successful snapshot', async (t) => {
  const ownerId = '9007199254740993';
  const { date } = apiContract.istanbulMidnight[0];
  const activePlan = { id: '9007199254740995', title: 'Synthetic plan' };
  const lastDay = { date, planId: activePlan.id, dayNumber: 21, followedPlan: true };
  const today = { ...lastDay, meals: [{ title: 'Synthetic meal' }] };
  const latestWeight = { ...apiContract.weightMeasurement.json, userId: ownerId, weightKg: 80 };
  const profile = {
    userId: ownerId, heightCm: 180, birthDate: '2000-12-31', sexForCalculation: 'male',
    activityLevel: 'sedentary', goalType: 'weight_loss', targetWeightKg: 75,
    goalStartWeightKg: 83, goalStartedAt: '2025-01-01T00:00:00.000Z',
  };
  const adherence = { checkDate: date, todayStatus: 'yes', streakCount: 2 };
  const progress = {
    ...adherence, currentWeightKg: 80, goalType: 'weight_loss', targetWeightKg: 75, goalStartWeightKg: 83,
  };
  const sqlResults = [
    {}, { rows: [progress] }, { rows: [{ ...profile, currentWeightKg: 80 }] },
    { rows: [latestWeight] }, { rows: [activePlan] }, { rows: [today] }, {},
  ][Symbol.iterator]();
  const query = t.mock.fn(async () => sqlResults.next().value);
  const release = t.mock.fn();
  const request = await dashboardRequest(t, {
    query: async () => ({ rows: [{ id: ownerId }] }),
    connect: async () => ({ query, release }),
  });
  const response = await request('valid');

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    profile, onboardingComplete: true, latestWeight,
    metrics: { currentWeightKg: 80, bmi: 24.69, bmrKcalPerDay: 1800, maintenanceKcalPerDay: 2160, targetKcalPerDay: 1910 },
    goal: {
      goalType: 'weight_loss', targetWeightKg: 75, goalStartWeightKg: 83, goalStartedAt: profile.goalStartedAt,
      weightChangeKg: -3, remainingWeightKg: 5, goalReached: false,
    },
    activePlan, today, adherence: { ...adherence, history: [lastDay] },
  });
  assert.equal(query.mock.callCount(), 7);
  assert.deepEqual(query.mock.calls.slice(1, 6).map(({ arguments: [statement, values] }) =>
    statement.values ?? values), [[ownerId], [ownerId], [ownerId], [ownerId], [ownerId, '2026-12-11', date, date]]);
  assert.equal(query.mock.calls.at(-1).arguments[0], 'COMMIT');
  assert.deepEqual(release.mock.calls[0].arguments, [false]);
});

test('dashboard discards the connection if rollback fails', async (t) => {
  const release = t.mock.fn();
  const query = t.mock.fn(async (statement) => {
    if (statement === 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY') return {};
    throw new Error('Synthetic connection loss');
  });
  const request = await dashboardRequest(t, {
    query: async () => ({ rows: [{ id: '9007199254740993' }] }),
    connect: async () => ({ query, release }),
  });
  const response = await request('valid');

  assert.equal(response.status, 500);
  assert.equal(query.mock.calls.at(-1).arguments[0], 'ROLLBACK');
  assert.deepEqual(release.mock.calls[0].arguments, [true]);
});

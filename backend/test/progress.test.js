import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { calculateWeightProgress } from '../src/services/weight-progress.service.js';

async function progressFixture(t, query) {
  const verifyIdToken = async (token) => token === 'valid' ? { uid: 'verified-user' } : undefined;
  const server = createApp({ allowedOrigins: [], pool: { query }, verifyIdToken }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/progress`;
  return (token, queryString = '') => fetch(url + queryString, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

test('progress requires a Firebase token and an existing application account', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [] }));
  const request = await progressFixture(t, query);
  for (const [token, status, code] of [
    ['', 401, 'UNAUTHORIZED'],
    ['invalid', 401, 'UNAUTHORIZED'],
    ['valid', 404, 'NOT_FOUND'],
  ]) {
    const response = await request(token);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await response.json()).error.code, code);
  }
  assert.equal(query.mock.callCount(), 1);
});

test('progress reads with the verified account ID and returns only its derived progress', async (t) => {
  const ownerId = '9007199254740993';
  const progress = {
    checkDate: '2026-01-22', todayStatus: 'unanswered', streakCount: 3,
    currentWeightKg: 80.47, goalType: 'weight_loss', targetWeightKg: 76.13, goalStartWeightKg: 81.23,
  };
  const query = t.mock.fn(async () => ({ rows: [] }));
  query.mock.mockImplementationOnce(async () => ({ rows: [{ id: ownerId }] }), 0);
  query.mock.mockImplementationOnce(async () => ({ rows: [progress] }), 1);
  const request = await progressFixture(t, query);
  const response = await request('valid', '?userId=2&checkDate=2020-01-01');

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), {
    ...progress, weightChangeKg: -0.76, remainingWeightKg: 4.34, goalReached: false,
  });
  assert.deepEqual(query.mock.calls.map(({ arguments: [statement] }) => statement.values), [
    ['verified-user'], [ownerId],
  ]);
});

test('weight progress uses the goal direction and the precision of stored measurements', () => {
  for (const [goalType, currentWeightKg, targetWeightKg, remainingWeightKg, goalReached] of [
    ['weight_loss', 79.91, 75.35, 4.56, false],
    ['weight_loss', 75.35, 75.35, 0, true],
    ['weight_loss', 74.9, 75.35, 0, true],
    ['weight_gain', 79.91, 80.01, 0.1, false],
    ['weight_gain', 81, 80.01, 0, true],
    ['maintenance', 80, 80, 0, true],
    ['maintenance', 79.91, 80, 0.09, false],
    ['maintenance', 80.11, 80, 0.11, false],
    ['weight_loss', null, 75.35, null, null],
    ['weight_loss', 79.91, null, null, null],
    [null, 79.91, 75.35, null, null],
  ]) {
    const progress = calculateWeightProgress({ currentWeightKg, goalType, targetWeightKg, goalStartWeightKg: null });
    assert.deepEqual(progress, { weightChangeKg: null, remainingWeightKg, goalReached });
  }

  assert.deepEqual(calculateWeightProgress({
    currentWeightKg: 79.91, goalType: 'weight_loss', targetWeightKg: 75.35, goalStartWeightKg: 80.17,
  }), { weightChangeKg: -0.26, remainingWeightKg: 4.56, goalReached: false });
  assert.equal(calculateWeightProgress({
    currentWeightKg: null, goalType: 'weight_loss', targetWeightKg: 75.35, goalStartWeightKg: 80.17,
  }).weightChangeKg, null);
});

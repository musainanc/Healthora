import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createChatContextLoader } from '../src/services/chat-context.service.js';
import { nutritionTopics } from '../src/services/nutrition-retrieval.service.js';

function fixture(weightKg) {
  const calls = [];
  const pool = {
    async query(query, values) {
      calls.push(typeof query === 'string' ? values : query.values);
      if (typeof query === 'string') return { rows: [] };
      return { rows: [{
        userId: '1', currentWeightKg: weightKg, heightCm: 180, birthDate: '2001-11-19',
        sexForCalculation: 'male', activityLevel: 'sedentary', goalType: 'weight_loss',
        targetWeightKg: 75, dietaryPreferences: { email: 'private@example.invalid' },
      }] };
    },
  };
  const loadContext = createChatContextLoader(pool, () => new Date('2026-11-18T21:00:00Z'));
  const ask = async (content) => (await loadContext({
    userId: '1', conversationId: '2', sequenceNumber: 3, content,
  }, nutritionTopics(content))).wellnessContext;
  return { ask, calls };
}

test('chat supplies only the derived G12 metrics relevant to the caller question', async () => {
  const { ask, calls } = fixture(80);
  assert.deepEqual(await ask('What is my BMI?'), { weightKg: 80, heightCm: 180, bmi: 24.69 });
  assert.deepEqual(await ask('What are my calorie needs?'), {
    weightKg: 80, heightCm: 180, ageYears: 25, sexForCalculation: 'male', activityLevel: 'sedentary',
    goalType: 'weight_loss', targetWeightKg: 75, bmrKcalPerDay: 1805,
    maintenanceKcalPerDay: 2166, targetKcalPerDay: 1916,
  });
  assert.deepEqual(await ask('What is BMI?'), {});
  assert.deepEqual(calls, [['1', '2', 3], ['1'], ['1', '2', 3], ['1'], ['1', '2', 3]]);
});

test('chat omits G12 metrics that are unavailable', async () => {
  const { ask } = fixture(null);
  const context = await ask('What are my BMI and calorie needs?');
  for (const field of ['bmi', 'bmrKcalPerDay', 'maintenanceKcalPerDay', 'targetKcalPerDay']) {
    assert.equal(Object.hasOwn(context, field), false);
  }
});

test('chat recognizes personal Turkish calorie questions and keeps general calorie questions unpersonalized', async () => {
  const { ask, calls } = fixture(80);
  assert.equal((await ask('Günde kaç kalori almalıyım?')).targetKcalPerDay, 1916);
  assert.equal((await ask('Günde kaç kalori tüketmeliyim?')).targetKcalPerDay, 1916);
  assert.equal((await ask('Günlük kalori ihtiyacım ne kadar?')).targetKcalPerDay, 1916);
  assert.deepEqual(await ask('Bir yetişkin günde kaç kalori almalı?'), {});
  assert.deepEqual(await ask('Günde kaç kalori almalıyız?'), {});
  assert.deepEqual(calls, [
    ['1', '2', 3], ['1'], ['1', '2', 3], ['1'], ['1', '2', 3], ['1'],
    ['1', '2', 3], ['1', '2', 3],
  ]);
});

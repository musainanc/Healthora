import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createChatContextLoader } from '../src/services/chat-context.service.js';
import { labDisclaimers } from '../src/services/gemini-chat.service.js';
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
  const energyContext = {
    weightKg: 80, heightCm: 180, ageYears: 25, sexForCalculation: 'male', activityLevel: 'sedentary',
    goalType: 'weight_loss', targetWeightKg: 75, bmrKcalPerDay: 1805,
    maintenanceKcalPerDay: 2166, targetKcalPerDay: 1733,
    nutritionTargets: {
      goalType: 'weight_loss', referenceWeightKg: 80, proteinGPerKg: { min: 1.2, target: 1.4, max: 1.6 },
      energyKcal: { min: 1646, target: 1733, max: 1820 }, proteinG: { min: 96, target: 112, max: 128 },
      fatG: { min: 48, target: 58, max: 67 }, carbsG: { min: 154, target: 191, max: 229 },
    },
  };
  assert.deepEqual(await ask('What are my calorie needs?'), energyContext);
  // A personal protein question gets the same targets as meal plans.
  assert.deepEqual(await ask('Günde ne kadar protein almalıyım?'), energyContext);
  assert.deepEqual(await ask('Proteinin faydaları neler?'), {});
  assert.deepEqual(await ask('What is BMI?'), {});
  assert.deepEqual(calls, [['1', '2', 3], ['1'], ['1', '2', 3], ['1'], ['1', '2', 3], ['1'], ['1', '2', 3], ['1', '2', 3]]);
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
  assert.equal((await ask('Günde kaç kalori almalıyım?')).targetKcalPerDay, 1733);
  assert.equal((await ask('Günde kaç kalori tüketmeliyim?')).targetKcalPerDay, 1733);
  assert.equal((await ask('Günlük kalori ihtiyacım ne kadar?')).targetKcalPerDay, 1733);
  assert.deepEqual(await ask('Bir yetişkin günde kaç kalori almalı?'), {});
  assert.deepEqual(await ask('Günde kaç kalori almalıyız?'), {});
  assert.deepEqual(calls, [
    ['1', '2', 3], ['1'], ['1', '2', 3], ['1'], ['1', '2', 3], ['1'],
    ['1', '2', 3], ['1', '2', 3],
  ]);
});

test('the latest lab interpretation stays in context after it leaves the history window', async () => {
  const notice = labDisclaimers.tr;
  const windowRows = (labInside = false) => Array.from({ length: 12 }, (_, index) => ({
    role: index % 2 ? 'assistant' : 'user',
    content: labInside && index === 1 ? `Synthetic report reading.\n\n${notice}` : `Synthetic turn ${index}`,
  }));
  const loader = (historyRows, labRows) => {
    const calls = [];
    const pool = {
      async query(sql, values) {
        // The profile read of a lab turn.
        if (typeof sql !== 'string') return { rows: [{ userId: '1', currentWeightKg: null }] };
        const text = sql;
        calls.push(text.includes('right(m.content') ? 'lab' : text.includes('ai_messages') ? 'history' : 'other');
        if (text.includes('right(m.content')) {
          assert.deepEqual(values, ['1', '2', 30, labDisclaimers.en, labDisclaimers.tr]);
          return { rows: labRows };
        }
        return { rows: text.includes('ai_messages') ? historyRows : [] };
      },
    };
    const load = createChatContextLoader(pool, () => new Date('2026-11-18T21:00:00Z'));
    return { calls, load: (turn = {}) => load({ userId: '1', conversationId: '2', sequenceNumber: 30, content: 'Ne yemeliyim?', ...turn }, []) };
  };

  // A full window without a lab reply reads the latest older one, without its notice.
  const pinned = loader(windowRows(), [{ content: `**Tahlil Özeti:**\n* Synthetic finding.\n\n${notice}` }]);
  const context = await pinned.load();
  assert.equal(context.labSummary, '**Tahlil Özeti:**\n* Synthetic finding.');
  assert.deepEqual(pinned.calls, ['history', 'lab']);

  // No extra read when the window holds the whole conversation, already holds a lab reply, or
  // the turn carries a new report.
  for (const [historyRows, turn] of [[windowRows().slice(0, 11), {}], [windowRows(true), {}], [windowRows(), { labResults: [] }]]) {
    const skipped = loader(historyRows, [{ content: `Unexpected.\n\n${notice}` }]);
    assert.equal((await skipped.load(turn)).labSummary, undefined);
    assert.ok(!skipped.calls.includes('lab'));
  }
  const none = loader(windowRows(), []);
  assert.equal((await none.load()).labSummary, undefined);
});

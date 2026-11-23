import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

const fixture = () => ({
  title: 'Fixture plan',
  days: Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ title: 'Apple', mealType: 'snack', caloriesKcal: 0 }],
  })),
});

test('plan previews validate provider output and never write through the HTTP route', async (t) => {
  let output = fixture();
  let diet = {};
  const app = createApp({
    allowedOrigins: [],
    pool: {
      async query(sql, args) {
        if (typeof sql === 'object') ({ text: sql, values: args } = sql);
        assert.match(sql, /^\s*SELECT/i);
        if (sql.includes('firebase_uid =')) return { rows: [{ id: '7' }] };
        assert.deepEqual(args, ['7']);
        return { rows: [{ dietaryPreferences: diet, currentWeightKg: '70.00' }] };
      },
    },
    verifyIdToken: async () => ({ uid: 'owner' }),
    planProposals: {
      generate: async () => ({ plan: output, excerptIds: ['known', 'unknown', 'known'] }),
      retrieve: () => [{ id: 'known', text: 'Fixture', title: 'Approved', url: 'https://example.com/' }],
    },
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const endpoint = `http://127.0.0.1:${server.address().port}/api/v1/ai/plan-proposals`;
  const post = (body = {}, authorization = 'Bearer owner') => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: authorization },
    body: JSON.stringify(body),
  });

  const unauthorized = await post({}, '');
  assert.equal(unauthorized.status, 401);
  await unauthorized.text();
  const success = await post();
  assert.equal(success.status, 200);
  const preview = await success.json();
  assert.equal(preview.plan.days.length, 21);
  assert.equal(preview.plan.days[0].meals[0].proteinG, null);
  assert.equal(preview.plan.days[0].meals[0].caloriesKcal, 0);
  assert.deepEqual(preview.sourceReferences, [{ title: 'Approved', url: 'https://example.com/' }]);

  output.days.pop();
  assert.equal((await (await post()).json()).error.code, 'AI_UPSTREAM_ERROR');
  output = fixture();
  output.days[0].meals = [];
  assert.equal((await (await post()).json()).error.code, 'AI_UPSTREAM_ERROR');

  output = fixture();
  diet = { exclusions: ['elma'] };
  assert.equal((await (await post()).json()).error.code, 'PLAN_DIET_UNVERIFIED');
  for (const day of output.days) day.meals[0].title = 'Banana';
  assert.equal((await post()).status, 200);
  diet = ['banana'];
  assert.equal((await (await post()).json()).error.code, 'PLAN_DIET_UNVERIFIED');
  diet = {};
  output = fixture();
  output.days[1].meals[0].title = 'Rice and lentils';
  const revision = await (await post({ currentPlan: preview.plan, changeRequest: 'Change day two', dayNumbers: [2] })).json();
  assert.equal(revision.plan.days[1].meals[0].title, 'Rice and lentils');
  const mealRevision = { currentPlan: preview.plan, changeRequest: 'Replace second day snack',
    mealTargets: [{ dayNumber: 2, position: 1 }] };
  assert.equal((await (await post(mealRevision)).json()).plan.days[1].meals[0].title, 'Rice and lentils');
  const invalidTarget = await post({ ...mealRevision, mealTargets: [{ dayNumber: 2, position: 2 }] });
  assert.equal(invalidTarget.status, 422);
  await invalidTarget.text();
  output.days[0].meals[0].title = 'Undesired change';
  assert.equal((await (await post({ currentPlan: preview.plan, changeRequest: 'Change day two', dayNumbers: [2] })).json()).error.code, 'AI_UPSTREAM_ERROR');
});

test('the plan deadline aborts the model and discards late output', async () => {
  const { proposePlan } = await import('../src/services/plan-proposal.service.js');
  let signal;
  let resolveProvider;
  const pending = proposePlan({
    deadlineMs: 15,
    generate: (input) => {
      signal = input.signal;
      return new Promise((resolve) => { resolveProvider = resolve; });
    },
  }, {}, { profile: null, currentWeightKg: null });
  await assert.rejects(pending, { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(signal.aborted, true);
  resolveProvider({ plan: fixture(), excerptIds: [] });
});

test('Gemini receives a minimal plan schema while Healthora enforces business rules', async () => {
  const { createGeminiPlanAdapter } = await import('../src/services/plan-proposal.service.js');
  const generate = createGeminiPlanAdapter(async ({ schema, instruction }) => {
    const day = schema.properties.plan.properties.days.items;
    const meal = day.properties.meals.items;
    assert.deepEqual(Object.keys(day.properties), ['dayNumber', 'meals']);
    assert.deepEqual(Object.keys(meal.properties), ['mealType', 'title']);
    assert.doesNotMatch(JSON.stringify(schema), /"minItems"|"maxItems"|"minimum"|"maximum"|"enum"/);
    assert.match(instruction, /exactly 21 days/i);
    assert.match(instruction, /caloriesKcal/);
  });
  await generate({ locale: 'tr' });
});

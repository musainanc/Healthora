import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { aiRequestLimits } from '../src/middleware/ai-rate-limit.js';

const fixture = () => ({
  title: 'Fixture plan',
  days: Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ title: 'Apple', mealType: 'snack', caloriesKcal: 0 }],
  })),
});

test('plan previews validate provider output and never write through the HTTP route', async (t) => {
  let output = fixture();
  let diet = {};
  let generatedChunks = 0;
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
      generate: async () => {
        generatedChunks += 1;
        return { plan: output, excerptIds: ['known', 'unknown', 'known'] };
      },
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
  const restored = await (await post({ currentPlan: preview.plan, changeRequest: 'Change day two', dayNumbers: [2] })).json();
  assert.deepEqual(restored.plan.days[0], preview.plan.days[0]);

  let limited;
  for (let attempt = 0; attempt <= aiRequestLimits.plan; attempt += 1) {
    const result = await post();
    if (result.status === 429) {
      limited = result;
      break;
    }
    assert.equal(result.status, 200);
    await result.json();
  }
  assert.equal(limited?.status, 429);
  assert.match(limited.headers.get('Retry-After'), /^[1-9]\d*$/);
  assert.equal((await limited.json()).error.code, 'AI_RATE_LIMITED');
  const beforeRejected = generatedChunks;
  assert.equal((await post()).status, 429);
  assert.equal(generatedChunks, beforeRejected);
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

test('Gemini receives a compact plan schema while Healthora enforces business rules', async () => {
  const { createGeminiPlanAdapter } = await import('../src/services/plan-proposal.service.js');
  const generate = createGeminiPlanAdapter(async ({ schema, instruction }) => {
    const day = schema.properties.plan.properties.days.items;
    const meal = day.properties.meals.items;
    assert.deepEqual(Object.keys(day.properties), ['dayNumber', 'meals']);
    assert.deepEqual(Object.keys(meal.properties),
      ['mealType', 'title', 'portionDescription', 'caloriesKcal', 'proteinG', 'carbsG', 'fatG']);
    assert.deepEqual(meal.required, Object.keys(meal.properties));
    assert.doesNotMatch(JSON.stringify(schema), /"minItems"|"maxItems"|"minimum"|"maximum"|"additionalProperties"/);
    assert.match(instruction, /requestedDays/);
    assert.match(instruction, /caloriesKcal/);
  });
  await generate({ locale: 'tr' });
});

test('scoped revisions carry forward portions and nutrition omitted by the Gemini schema', async () => {
  const { createGeminiPlanAdapter, proposePlan } = await import('../src/services/plan-proposal.service.js');
  const { readPlan } = await import('../src/validation/plans.js');
  const original = fixture();
  original.days[0].calorieTargetKcal = 320;
  original.days[0].meals[0].portionDescription = 'One apple';
  original.days[0].meals[0].proteinG = 1;
  original.days[1].calorieTargetKcal = 1800;
  original.days[1].proteinTargetG = 75;
  original.days[1].meals.push({ mealType: 'lunch', title: 'Rice and lentils', portionDescription: 'One bowl' });
  const currentPlan = readPlan(original);
  const generate = createGeminiPlanAdapter(async ({ schema }) => {
    const dayFields = schema.properties.plan.properties.days.items.properties;
    const select = (value, fields) => Object.fromEntries(Object.keys(fields).map((key) => [key, value[key]]));
    const days = original.days.map((day) => ({
      ...select(day, dayFields),
      meals: day.meals.map((meal) => select(meal, dayFields.meals.items.properties)),
    }));
    days[1].meals[0].title = 'Banana';
    return { plan: { title: 'Attempted rename', days }, excerptIds: [] };
  });
  const profile = { profile: null, currentWeightKg: null };
  const wholeDay = await proposePlan({ generate }, { currentPlan, dayNumbers: [2] }, profile);
  assert.equal(wholeDay.plan.title, currentPlan.title);
  assert.deepEqual(wholeDay.plan.days[0], currentPlan.days[0]);
  assert.equal(wholeDay.plan.days[1].meals[0].title, 'Banana');
  const oneMeal = await proposePlan({ generate }, { currentPlan, mealTargets: [{ dayNumber: 2, position: 1 }] }, profile);
  assert.deepEqual(oneMeal.plan.days[1].meals[1], currentPlan.days[1].meals[1]);
  assert.equal(oneMeal.plan.days[1].calorieTargetKcal, 1800);
  assert.equal(oneMeal.plan.days[1].proteinTargetG, 75);
});

test('a vegan preview carries its constraint into the next targeted revision', async () => {
  const { proposePlan } = await import('../src/services/plan-proposal.service.js');
  const { readProposalRequest } = await import('../src/validation/plans.js');
  const profile = { profile: null, currentWeightKg: null };
  const provider = (plan) => ({ generate: async () => ({ plan, excerptIds: [] }) });
  const preview = await proposePlan(provider(fixture()), { dietaryPreference: 'vegan' }, profile);
  assert.equal(preview.dietaryPreference, 'vegan');

  const payload = { currentPreview: preview, changeRequest: 'Replace day two', dayNumbers: [2] };
  const revision = readProposalRequest(payload);
  assert.throws(() => readProposalRequest({ ...payload, dietaryPreference: 'vegetarian' }), { status: 422 });
  const changed = fixture();
  changed.days[1].meals[0].title = 'Chicken and rice';
  await assert.rejects(proposePlan(provider(changed), revision, profile), { code: 'PLAN_DIET_UNVERIFIED' });
  changed.days[1].meals[0].title = 'Banana';
  const revised = await proposePlan(provider(changed), revision, profile);
  assert.equal(revised.dietaryPreference, 'vegan');
  assert.equal(revised.plan.days[1].meals[0].title, 'Banana');
  assert.equal(readProposalRequest({
    currentPlan: preview.plan, dietaryPreference: 'vegan', changeRequest: 'Replace day two', dayNumbers: [2],
  }).dietaryPreference, 'vegan');
});

test('revisions preserve existing recipe links and reject introduced links', async () => {
  const { proposePlan } = await import('../src/services/plan-proposal.service.js');
  const { readPlan } = await import('../src/validation/plans.js');
  const original = fixture();
  original.days[0].meals[0].description = 'Recipe: https://example.com/apple';
  const currentPlan = readPlan(original);
  const generated = fixture();
  generated.days[1].meals[0].title = 'Banana';
  const provider = { generate: async () => ({ plan: generated, excerptIds: [] }) };
  const request = { currentPlan, dayNumbers: [2] };
  const profile = { profile: null, currentWeightKg: null };
  const revised = await proposePlan(provider, request, profile);
  assert.equal(revised.plan.days[0].meals[0].description, original.days[0].meals[0].description);

  generated.days[1].meals[0].description = 'New link: https://example.com/banana';
  await assert.rejects(proposePlan(provider, request, profile), { code: 'AI_UPSTREAM_ERROR' });
});

import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { configureChatReply, configurePlanProposals } from '../src/config/gemini.js';
import { createChatReply } from '../src/services/chat-reply.service.js';
import { createGeminiChatAdapter, createGeminiStructuredGenerator } from '../src/services/gemini-chat.service.js';
import { createGeminiPlanAdapter, proposePlan } from '../src/services/plan-proposal.service.js';
import { readPlan } from '../src/validation/plans.js';

const noProfile = { profile: null, currentWeightKg: null };
const completed = (output) => Response.json({ candidates: [{
  finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] },
}] });
const meal = (overrides = {}) => ({
  mealType: 'breakfast', title: 'Oat bowl', portionDescription: '60 g oats with milk',
  caloriesKcal: 350, proteinG: 12, carbsG: 55, fatG: 8, ...overrides,
});
const generatedPlan = (meals = () => [meal(), meal({ mealType: 'dinner', title: 'Lentil soup', caloriesKcal: 420 })]) => ({
  title: 'Synthetic plan',
  days: Array.from({ length: 21 }, (_, index) => ({ dayNumber: index + 1, meals: meals(index) })),
});

test('chat replies are available with only a Gemini key and no approved corpus', async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(typeof await configureChatReply({}, { GEMINI_API_KEY: 'synthetic-key' }), 'function');
    assert.equal(typeof await configureChatReply({}, {
      GEMINI_API_KEY: 'synthetic-key', G15_NUTRITION_CORPUS_FILE: 'missing-synthetic-corpus.json',
    }), 'function');
    assert.equal(await configureChatReply({}, {}), undefined);
    assert.equal(typeof (await configurePlanProposals({ GEMINI_API_KEY: 'synthetic-key' })).generate, 'function');
  } finally {
    console.warn = warn;
  }
});

test('transient provider overload is retried once within the same request', async () => {
  let calls = 0;
  const generate = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0,
    fetchImpl: async () => {
      calls += 1;
      return calls === 1 ? new Response('busy', { status: 503 }) : completed({ ok: true });
    },
  });
  assert.deepEqual(await generate({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 }), { ok: true });
  assert.equal(calls, 2);

  calls = 0;
  const rejected = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0,
    fetchImpl: async () => { calls += 1; return new Response('bad', { status: 400 }); },
  });
  await assert.rejects(rejected({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 }));
  assert.equal(calls, 1);
});

test('Gemini is asked for meal nutrition values and a constrained meal type', async () => {
  let request;
  await createGeminiPlanAdapter(async (options) => { request = options; })({ locale: 'en' });
  const mealSchema = request.schema.properties.plan.properties.days.items.properties.meals.items;
  for (const field of ['caloriesKcal', 'proteinG', 'carbsG', 'fatG']) {
    assert.equal(mealSchema.properties[field].type, 'number', field);
    assert.ok(mealSchema.required.includes(field), field);
  }
  assert.deepEqual(mealSchema.properties.mealType.enum, ['breakfast', 'lunch', 'dinner', 'snack']);
  assert.match(request.instruction, /changeRequest/);
  assert.doesNotMatch(JSON.stringify(request.schema), /"minItems"|"maxItems"|"minimum"|"maximum"/);
});

test('generated plans keep nutrition values and tolerate harmless formatting drift', async () => {
  const output = generatedPlan(() => [
    meal({ mealType: ' Breakfast ', caloriesKcal: 350.456, proteinG: 12.004 }),
    meal({ mealType: 'Akşam yemeği', title: `  ${'Lentil soup '.repeat(30)}`, caloriesKcal: 420, fatG: -3 }),
  ]);
  output.days.reverse().forEach((day, index) => { day.dayNumber = index; });
  const proposal = await proposePlan({ generate: async () => ({ plan: output, excerptIds: 'none' }) }, {}, noProfile);
  const [first] = proposal.plan.days;
  assert.equal(proposal.plan.days.length, 21);
  assert.deepEqual(proposal.plan.days.map(({ dayNumber }) => dayNumber), Array.from({ length: 21 }, (_, i) => i + 1));
  assert.equal(first.meals[0].mealType, 'breakfast');
  assert.equal(first.meals[0].caloriesKcal, 350.46);
  assert.equal(first.meals[0].proteinG, 12);
  assert.equal(first.meals[0].carbsG, 55);
  assert.equal(first.meals[1].mealType, 'dinner');
  assert.equal(first.meals[1].fatG, null);
  assert.ok([...first.meals[1].title].length <= 200);
  assert.equal(first.calorieTargetKcal, 770.46);
  assert.equal(first.proteinTargetG, 24);
  assert.deepEqual(proposal.sourceReferences, []);
  assert.deepEqual(readPlan(proposal.plan), proposal.plan);
});

test('targeted revisions merge a provider response that contains only the requested days', async () => {
  const currentPlan = readPlan(generatedPlan());
  const onlyDayFive = { title: 'Ignored', days: [{ dayNumber: 5, meals: [meal({ title: 'Budget bean stew', caloriesKcal: 300 })] }] };
  const revised = await proposePlan({ generate: async () => ({ plan: onlyDayFive, excerptIds: [] }) },
    { currentPlan, changeRequest: 'Make day five budget friendly', dayNumbers: [5] }, noProfile);
  assert.equal(revised.plan.title, currentPlan.title);
  assert.deepEqual(revised.plan.days[3], currentPlan.days[3]);
  assert.equal(revised.plan.days[4].meals.length, 1);
  assert.equal(revised.plan.days[4].meals[0].title, 'Budget bean stew');
  assert.equal(revised.plan.days[4].calorieTargetKcal, 300);

  const replacement = { title: 'Ignored', days: [{ dayNumber: 2, meals: [meal({ mealType: 'dinner', title: 'Cheap pasta' })] }] };
  const mealOnly = await proposePlan({ generate: async () => ({ plan: replacement, excerptIds: [] }) },
    { currentPlan, changeRequest: 'Cheaper dinner', mealTargets: [{ dayNumber: 2, position: 2 }] }, noProfile);
  assert.deepEqual(mealOnly.plan.days[1].meals[0], currentPlan.days[1].meals[0]);
  assert.equal(mealOnly.plan.days[1].meals[1].title, 'Cheap pasta');
  assert.equal(mealOnly.plan.days[1].calorieTargetKcal, currentPlan.days[1].calorieTargetKcal);

  await assert.rejects(proposePlan({ generate: async () => ({ plan: { title: 'x', days: [] }, excerptIds: [] }) },
    { currentPlan, changeRequest: 'Change day five', dayNumbers: [5] }, noProfile), { code: 'AI_UPSTREAM_ERROR' });
});

test('constrained plans drop generated free text instead of failing the whole proposal', async () => {
  const output = generatedPlan(() => [meal({ title: 'Banana', mealType: 'snack', portionDescription: 'One banana' })]);
  const proposal = await proposePlan({ generate: async () => ({ plan: output, excerptIds: [] }) },
    { dietaryPreference: 'vegan' }, noProfile);
  assert.equal(proposal.plan.days[0].meals[0].portionDescription, null);
  assert.equal(proposal.plan.days[0].meals[0].caloriesKcal, 350);
});

test('chat can hand a clear plan change request to the plan proposal flow', async (t) => {
  let instruction;
  let output = {
    disposition: 'answer', content: 'I can prepare a budget-friendly version for you to review.', excerptIds: [],
    planChangeRequest: ' Make the whole plan budget friendly for a student. ',
  };
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture',
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      instruction = body.systemInstruction.parts[0].text;
      assert.ok(body.generationConfig.responseJsonSchema.required.includes('planChangeRequest'));
      return completed(output);
    },
  });
  const reply = createChatReply({ generate, retrieve: () => [], loadContext: async () => ({ history: [], wellnessContext: {} }) });
  const direct = await reply({ content: 'I am a student, make my plan budget friendly', locale: 'en' });
  assert.equal(direct.planChangeRequest, 'Make the whole plan budget friendly for a student.');
  assert.match(instruction, /planChangeRequest/);

  const message = (id, role, sequenceNumber, content, status = 'completed') => ({
    id, role, sequenceNumber, content, status, requestId: 'turn', sourceReferences: null,
  });
  const client = {
    async query(sql, args = []) {
      if (sql.includes('FOR UPDATE')) return { rowCount: 1, rows: [{ id: '9' }] };
      if (sql.includes('INSERT INTO public.ai_messages')) {
        return { rows: [message('1', 'user', 1, args[1]), message('2', 'assistant', 2, '', 'pending')] };
      }
      if (sql.includes('SET status = $3')) return { rows: [message('2', 'assistant', 2, args[3])] };
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const app = createApp({
    allowedOrigins: [],
    verifyIdToken: async () => ({ uid: 'owner' }),
    generateReply: reply,
    pool: {
      async query(sql) {
        const text = typeof sql === 'object' ? sql.text : sql;
        return text.includes('firebase_uid =') ? { rows: [{ id: '7' }] } : { rows: [], rowCount: 0 };
      },
      connect: async () => client,
    },
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const send = () => fetch(`http://127.0.0.1:${server.address().port}/api/v1/ai/conversations/9/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ content: 'I am a student, make my plan budget friendly', requestId: 'turn', locale: 'en' }),
  });
  const response = await send();
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.assistantMessage.content, output.content);
  assert.deepEqual(body.planRevision, { changeRequest: 'Make the whole plan budget friendly for a student.' });

  output = { disposition: 'answer', content: 'Protein supports muscle repair.', excerptIds: [], planChangeRequest: '' };
  const plain = await (await send()).json();
  assert.equal(plain.planRevision, undefined);
});

test('overloaded or unknown models fail over to the next configured model', async () => {
  const calls = [];
  const generate = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['gemini-3-busy', 'gemini-gone', 'gemini-3-ok'], retryDelayMs: 0,
    fetchImpl: async (url, options) => {
      const model = url.match(/models\/([^:]+)/)[1];
      calls.push({ model, thinking: JSON.parse(options.body).generationConfig.thinkingConfig });
      if (model === 'gemini-3-busy') return new Response('busy', { status: 503 });
      if (model === 'gemini-gone') return new Response('gone', { status: 404 });
      return completed({ ok: model });
    },
  });
  assert.deepEqual(await generate({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 }), { ok: 'gemini-3-ok' });
  assert.deepEqual(calls.map(({ model }) => model), ['gemini-3-busy', 'gemini-gone', 'gemini-3-ok']);
  assert.deepEqual(calls[0].thinking, { thinkingLevel: 'minimal' });
  assert.equal(calls[1].thinking, undefined);
});

test('output rejected by the caller and slow attempts move on to another model', async () => {
  let rejectedCalls = 0;
  const generate = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['bad-output', 'good-output'], retryDelayMs: 0,
    fetchImpl: async (url) => {
      if (url.includes('bad-output')) { rejectedCalls += 1; return completed({ valid: false }); }
      return completed({ valid: true });
    },
  });
  const accept = (value) => { if (!value.valid) throw new Error('invalid'); };
  assert.deepEqual(await generate({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10, accept }), { valid: true });
  assert.equal(rejectedCalls, 1);

  let slowSignal;
  const hedged = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['slow', 'fast'], hedgeMs: 5,
    fetchImpl: async (url, options) => {
      if (url.includes('fast')) return completed({ model: 'fast' });
      slowSignal = options.signal;
      return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason)));
    },
  });
  assert.deepEqual(await hedged({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 }), { model: 'fast' });
  assert.equal(slowSignal.aborted, true);
});

test('a full plan is generated as three parallel weekly requests', async () => {
  const requests = [];
  const proposal = await proposePlan({
    generate: async ({ requestedDays, currentPlan, accept }) => {
      requests.push(requestedDays);
      assert.equal(typeof accept, 'function');
      assert.equal(currentPlan, undefined);
      return { plan: { title: `Week ${requests.length}`, days: requestedDays.map((dayNumber) => ({ dayNumber, meals: [meal()] })) }, excerptIds: [] };
    },
  }, { locale: 'en' }, noProfile);
  assert.deepEqual(requests.map((days) => [days[0], days.at(-1), days.length]), [[1, 7, 7], [8, 14, 7], [15, 21, 7]]);
  assert.equal(proposal.plan.title, 'Week 1');
  assert.equal(proposal.plan.days.length, 21);

  let aborted;
  await assert.rejects(proposePlan({
    generate: ({ requestedDays, signal }) => requestedDays[0] === 1
      ? Promise.resolve({ plan: { title: 'x', days: [] }, excerptIds: [] })
      : new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(signal.reason); })),
  }, {}, noProfile), { code: 'AI_UPSTREAM_ERROR' });
  assert.equal(aborted, true);
});

test('a rate-limited model cools down and an exhausted quota is reported as a usage limit', async (t) => {
  const { resetModelCooldowns } = await import('../src/services/gemini-chat.service.js');
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  const warn = console.warn;
  console.warn = () => {};
  t.after(() => { console.warn = warn; });
  const calls = [];
  const quota = () => Response.json({ error: { code: 429, details: [{ retryDelay: '120s' }] } }, { status: 429 });
  const generate = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['quota-model', 'busy-model'], retryDelayMs: 0,
    fetchImpl: async (url) => {
      const model = url.match(/models\/([^:]+)/)[1];
      calls.push(model);
      return model === 'quota-model' ? quota() : new Response('busy', { status: 503 });
    },
  });
  const options = { instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 };
  await assert.rejects(generate(options), (error) => error.code !== 'AI_RATE_LIMITED');
  assert.deepEqual(calls, ['quota-model', 'busy-model', 'busy-model']);

  calls.length = 0;
  const limited = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['quota-model', 'other-quota'], retryDelayMs: 0,
    fetchImpl: async (url) => { calls.push(url.match(/models\/([^:]+)/)[1]); return quota(); },
  });
  await assert.rejects(limited(options), { status: 429, code: 'AI_RATE_LIMITED' });
  assert.deepEqual(calls, ['other-quota']);
  calls.length = 0;
  await assert.rejects(limited(options), { code: 'AI_RATE_LIMITED' });
  assert.deepEqual(calls, []);
  await assert.rejects(proposePlan({ generate: createGeminiPlanAdapter(limited) }, {}, noProfile), { code: 'AI_RATE_LIMITED' });
});

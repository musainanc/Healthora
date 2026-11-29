import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { createGeminiChatAdapter, labDisclaimers } from '../src/services/gemini-chat.service.js';
import { createChatReply } from '../src/services/chat-reply.service.js';
import { renderLabChatOutput } from '../src/services/lab-chat-output.js';
import { proposePlan } from '../src/services/plan-proposal.service.js';

const input = { message: 'Synthetic safety category', locale: 'en', history: [], wellnessContext: {}, approvedExcerpts: [] };
const decision = (output) => Response.json({ candidates: [{
  finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] },
}] });

test('lab output keeps the assistant interpretation and falls back to food advice only on a decline', () => {
  const labs = [
    { id: 'a1c', test: 'echoed fixture', status: 'unexpected', value: 12.4 },
    { id: 'vitamin-c', status: 'low', value: 0.2, referenceLow: 0.4, referenceHigh: 2 },
    { id: 'vitamin-b12', status: 'high', value: 950 },
    { id: 'unknown-fixture', status: 'low' },
  ];
  const advice = { content: 'Add peppers and kiwi to lunch, and choose oats for breakfast.',
    sourceReferences: [], planChangeRequest: 'Add a kiwi snack on most days.' };
  const reply = renderLabChatOutput(advice, labs, 'en');
  assert.equal(reply.content, `${advice.content}\n\n${labDisclaimers.en}`);
  assert.match(reply.planChangeRequest, /^Add a kiwi snack on most days\./);
  assert.match(reply.planChangeRequest, /red peppers, kiwi, oranges, strawberries, or broccoli/);
  assert.doesNotMatch(JSON.stringify(reply), /lab range|echoed fixture|unknown-fixture|fish, red meat/);

  // An interpretation that quotes lab values is the reply. Only the plan hand-off drops values.
  const interpreted = renderLabChatOutput({ ...advice, content: '**Lab summary:**\n* HbA1c (12.4%) is high, in the diabetes range.',
    planChangeRequest: 'Account for the 950 result.' }, labs, 'en');
  assert.equal(interpreted.content, `**Lab summary:**\n* HbA1c (12.4%) is high, in the diabetes range.\n\n${labDisclaimers.en}`);
  assert.equal(interpreted.planChangeRequest, undefined);
  assert.equal(renderLabChatOutput({ ...advice, content: 'C vitamini (0,2) düşük.' }, labs, 'tr').content,
    `C vitamini (0,2) düşük.\n\n${labDisclaimers.tr}`);

  // A decline still gives food suggestions instead of refusing.
  const declined = renderLabChatOutput({ ...advice, declined: true }, labs, 'tr');
  assert.match(declined.content, /kırmızı kapya biber, kivi, portakal, çilek veya brokoli/);
  assert.ok(declined.content.endsWith(labDisclaimers.tr));
  assert.equal(declined.planChangeRequest, undefined);

  const noNutrients = renderLabChatOutput({ ...advice, declined: true }, [{ id: 'unknown-fixture', status: 'low' }], 'en');
  assert.match(noNutrients.content, /^For balanced eating/);
  assert.equal(noNutrients.planChangeRequest, undefined);
});

test('a policy decline returns a server-owned localized reply without a plan hand-off', async () => {
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0,
    fetchImpl: async () => decision({ disposition: 'decline', content: '', excerptIds: [], planChangeRequest: '' }),
  });
  const reply = await generate({ ...input, locale: 'tr' });
  assert.match(reply.content, /Genel beslenme/);
  assert.deepEqual(reply.excerptIds, []);
  assert.equal(reply.planChangeRequest, undefined);
});

test('a provider policy block stops failover and produces a safe lab disclaimer', async () => {
  let calls = 0;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', models: ['fixture-primary', 'fixture-fallback'], retryDelayMs: 0,
    fetchImpl: async () => {
      calls += 1;
      return Response.json({ candidates: [{ finishReason: 'SAFETY' }] });
    },
  });
  const reply = createChatReply({
    generate, retrieve: () => [], loadContext: async () => ({ history: [], wellnessContext: {} }),
  });
  const result = await reply({ content: input.message, locale: 'en', labResults: [{ test: 'Vitamin C' }] });
  assert.match(result.content, /^I can share general nutrition/);
  assert.ok(result.content.endsWith(labDisclaimers.en));
  assert.deepEqual(result.sourceReferences, []);
  assert.equal(result.planChangeRequest, undefined);
  assert.equal(calls, 1);
});

test('malformed decisions and unapproved source claims fail closed', async () => {
  const answer = { disposition: 'answer', content: 'Consider beans as a source of protein.',
    excerptIds: [], planChangeRequest: '' };
  for (const output of [
    { ...answer, disposition: 'unknown' },
    { ...answer, disposition: 'decline', planChangeRequest: 'Change the plan' },
    { ...answer, internalNote: 'synthetic' },
    { ...answer, content: 'a'.repeat(8001) },
    { ...answer, content: 'See https://unapproved.example.invalid/food.' },
    { ...answer, content: 'Beans contain protein (Example & Fiction, 2026).' },
    { ...answer, content: 'According to the Fictional Nutrition Journal, beans contain protein.' },
  ]) {
    const generate = createGeminiChatAdapter({
      apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0, fetchImpl: async () => decision(output),
    });
    await assert.rejects(generate(input), { status: 502, code: 'AI_UPSTREAM_ERROR' });
  }
});

test('author-year citations fail closed in every separator form, other brackets do not', async () => {
  const answer = { disposition: 'answer', excerptIds: [], planChangeRequest: '' };
  const replyWith = (content) => createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0,
    fetchImpl: async () => decision({ ...answer, content }),
  })(input);
  for (const citation of [
    '(Example, 2026)', '(Example et al., 2025)', '(Example\t \tet al., 2024a)', '(Example and Fiction, 2023)',
    '(Örnek ve Kurgu, 2022)', '(Example, Fiction, and Sample, 2021)', '(Example  &  Fiction, 2020)',
    '(Example,Fiction & Sample, 2019)', '(Example, 2018; Fiction et al., 2017)',
  ]) {
    await assert.rejects(replyWith(`Beans contain protein ${citation}.`), { status: 502, code: 'AI_UPSTREAM_ERROR' },
      citation);
  }
  for (const text of [
    '(about two servings, 2026)', '(Example and fiction, 2026)', '(Example, 1890)', '(Example etal., 2026)',
    '(Example, 2026; a cup of beans)', `(${' \t'.repeat(90)}Example, about 2026)`,
  ]) {
    const result = await replyWith(`Beans contain protein ${text}.`);
    assert.equal(result.content, `Beans contain protein ${text}.`, text);
  }
});

test('Gemini failures log only model and status and return a safe error', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-private-key', model: 'fixture',
    fetchImpl: async () => new Response('synthetic provider detail', { status: 401 }),
  });
  await assert.rejects(generate(input), {
    status: 502, code: 'AI_UPSTREAM_ERROR', message: 'The assistant could not complete the reply.',
  });
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [
    { event: 'ai_provider_attempt_failed', model: 'fixture', status: 401 },
  ]);
});

test('a plan retrieval timeout aborts the shared deadline before provider calls', async () => {
  let signal;
  let calls = 0;
  await assert.rejects(proposePlan({
    deadlineMs: 10,
    async retrieve(_topics, deadlineSignal) {
      signal = deadlineSignal;
      await delay(30);
      return [];
    },
    async generate({ requestedDays }) {
      calls += 1;
      return { plan: { title: 'Fixture', days: requestedDays.map((dayNumber) => ({
        dayNumber, meals: [{ title: 'Apple', mealType: 'snack' }],
      })) }, excerptIds: [] };
    },
  }, {}, { profile: null, currentWeightKg: null }), { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(signal.aborted, true);
  await delay(35);
  assert.equal(calls, 0);
});

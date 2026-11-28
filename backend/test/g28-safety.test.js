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

test('lab output keeps the assistant food advice and never lists test statuses', () => {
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

  // A reply that repeats a lab value is replaced by server-owned food suggestions.
  const echoed = renderLabChatOutput({ ...advice, content: 'Your HbA1c of 12.4 is high.',
    planChangeRequest: 'Account for the 950 result.' }, labs, 'en');
  assert.match(echoed.content, /^I read your lab report\. Here are some food ideas/);
  assert.match(echoed.content, /red peppers, kiwi, oranges, strawberries, or broccoli/);
  assert.doesNotMatch(JSON.stringify(echoed), /12\.4|950|lab range/);
  assert.equal(echoed.planChangeRequest, undefined);
  assert.ok(echoed.content.endsWith(labDisclaimers.en));
  assert.match(renderLabChatOutput({ ...advice, content: 'Vitamin C 0,2 okundu.' }, labs, 'tr').content, /^Tahlil raporunu okudum/);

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

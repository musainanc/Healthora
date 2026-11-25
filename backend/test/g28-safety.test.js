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

test('lab output uses only catalog names, qualitative statuses and fixed foods', () => {
  const raw = { content: 'The result was a dozen.', sourceReferences: [{ title: 'a dozen' }],
    planChangeRequest: 'Use a dozen in the plan.' };
  const labs = [
    { id: 'a1c', test: 'echoed fixture', status: 'unexpected', value: 12 },
    { id: 'vitamin-c', status: 'low', value: 12 },
    { id: 'vitamin-b12', status: 'high', value: 12 },
    { id: 'unknown-fixture', status: 'low' },
  ];
  const reply = renderLabChatOutput(raw, labs, 'en', 'Update my plan.');
  assert.match(reply.content, /HbA1c: range status unavailable/);
  assert.match(reply.content, /Vitamin B12: above the lab range/);
  assert.ok(reply.content.endsWith(labDisclaimers.en));
  assert.match(reply.planChangeRequest, /oranges or peppers/);
  assert.doesNotMatch(JSON.stringify(reply), /a dozen|echoed fixture|unknown-fixture|fish or eggs/);
  assert.deepEqual(reply.sourceReferences, []);

  const refusal = renderLabChatOutput({ ...raw, declined: true }, labs, 'tr', 'Planımı güncelle.');
  assert.match(refusal.content, /^Genel beslenme/);
  assert.ok(refusal.content.endsWith(labDisclaimers.tr));
  assert.equal(refusal.planChangeRequest, undefined);

  const noResults = renderLabChatOutput(raw, [{ id: 'unknown-fixture', status: 'low' }], 'en');
  assert.match(noResults.content, /^A qualified healthcare professional/);
  assert.equal(noResults.planChangeRequest, undefined);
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

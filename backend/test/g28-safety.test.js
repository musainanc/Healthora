import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { createGeminiChatAdapter, labDisclaimers } from '../src/services/gemini-chat.service.js';
import { createChatReply } from '../src/services/chat-reply.service.js';
import { guardLabChatOutput } from '../src/services/lab-chat-output.js';
import { proposePlan } from '../src/services/plan-proposal.service.js';

const input = { message: 'Synthetic safety category', locale: 'en', history: [], wellnessContext: {}, approvedExcerpts: [] };
const decision = (output) => Response.json({ candidates: [{
  finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] },
}] });

test('lab output blocks measurements and keeps safe analyte names and plan suggestions', () => {
  const labs = [{ test: 'HbA1c', unit: 'mg/dl' }];
  const sources = [{ title: 'Approved fixture', url: 'https://example.invalid/approved' }];
  const safe = {
    content: 'HbA1c and vitamin B12 are in the report.', sourceReferences: sources,
    planChangeRequest: 'Add oranges as a snack.',
  };
  assert.deepEqual(guardLabChatOutput(safe, labs, 'en'), {
    ...safe, content: `${safe.content}\n\n${labDisclaimers.en}`,
  });
  for (const [locale, unsafe] of [
    ['en', 'The printed unit is mg / dL.'],
    ['en', 'The figure was one milligram.'],
    ['en', 'The figure was thirteen point five.'],
    ['tr', 'Ölçüm on miligramdı.'],
    ['tr', 'Ölçüm １３,５ olarak yazılmış.'],
  ]) {
    const reply = guardLabChatOutput({ ...safe, content: unsafe }, labs, locale);
    assert.ok(reply.content.endsWith(labDisclaimers[locale]));
    assert.ok(!reply.content.includes(unsafe));
    assert.deepEqual(reply.sourceReferences, []);
    assert.equal(reply.planChangeRequest, undefined);
  }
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

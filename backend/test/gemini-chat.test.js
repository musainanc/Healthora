import assert from 'node:assert/strict';
import { test } from 'node:test';
import { configureChatReply } from '../src/config/gemini.js';
import { createChatReply } from '../src/services/chat-reply.service.js';
import { createGeminiChatAdapter } from '../src/services/gemini-chat.service.js';
import { createNutritionRetriever } from '../src/services/nutrition-retrieval.service.js';

const source = {
  topics: ['protein'], title: 'Synthetic protein guide', url: 'https://example.invalid/protein',
  text: 'This is a synthetic excerpt for exercising source attribution.',
};
const turn = {
  userId: '123', conversationId: '456', requestId: 'fixture-turn',
  content: 'What is protein? My email is fixture@example.invalid.', sequenceNumber: 7, locale: 'en',
};
const completed = (output) => Response.json({ candidates: [{
  finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] },
}] });

test('chat starts without a nutrition corpus and replies with no source references', async (t) => {
  const calls = t.mock.method(globalThis, 'fetch', async () => completed({
    disposition: 'answer', content: 'Beans are a source of dietary fiber.', excerptIds: ['unknown'],
  }));
  const warn = t.mock.method(console, 'warn', () => {});
  const pool = { query: async () => ({ rows: [] }) };
  const reply = await configureChatReply(pool, { GEMINI_API_KEY: 'synthetic-key' });

  assert.equal(typeof reply, 'function');
  assert.deepEqual(await reply({ ...turn, content: 'What is fiber?' }), {
    content: 'Beans are a source of dietary fiber.', sourceReferences: [],
  });
  assert.equal(calls.mock.callCount(), 1);
  const [, { body }] = calls.mock.calls[0].arguments;
  const providerInput = JSON.parse(JSON.parse(body).contents[0].parts[0].text);
  assert.deepEqual(providerInput.approvedExcerpts, []);
  assert.equal(warn.mock.callCount(), 0);
});

test('Gemini receives bounded chat data and only cited approved URLs are returned', async () => {
  let request;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'gemini-fixture',
    fetchImpl: async (url, options) => {
      request = { url, ...options, body: JSON.parse(options.body) };
      return completed({ disposition: 'answer', content: ' Synthetic reply. ', excerptIds: ['unknown', 'source-1', 'source-2'] });
    },
  });
  const retrieve = createNutritionRetriever([source, { ...source, title: 'Duplicate URL excerpt' }]);
  let topics;
  const reply = createChatReply({
    generate,
    retrieve: (query) => { topics = query; return retrieve(query); },
    loadContext: async () => ({
      history: [{ role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Earlier answer' }],
      wellnessContext: { dietaryPreferences: ['vegetarian'] },
    }),
  });

  assert.deepEqual(await reply(turn), {
    content: 'Synthetic reply.', sourceReferences: [{ title: source.title, url: source.url }],
  });
  assert.deepEqual(topics, ['protein']);
  assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-fixture:generateContent');
  assert.equal(request.headers['x-goog-api-key'], 'synthetic-key');
  assert.equal(request.redirect, 'error');
  const context = JSON.parse(request.body.contents[0].parts[0].text);
  assert.deepEqual(context.history, [{ role: 'user', content: 'Earlier question' }, { role: 'assistant', content: 'Earlier answer' }]);
  const serialized = JSON.stringify(request.body);
  assert.match(serialized, /vegetarian/);
  assert.match(serialized, /synthetic excerpt/);
  assert.doesNotMatch(serialized, /fixture-turn|synthetic-key|"userId"|"conversationId"|https:\/\/example\.invalid\/protein/);
});

test('provider failures and unusable structured replies expose only a generic 502', async () => {
  const input = { message: 'Hello', locale: 'tr', history: [], wellnessContext: {}, approvedExcerpts: [] };
  const responses = [
    () => new Response('synthetic provider detail', { status: 503 }),
    () => new Response('synthetic malformed JSON'),
    () => completed({ disposition: 'answer', content: ' ', excerptIds: [] }),
    () => completed({ disposition: 'answer', content: 'Reply', excerptIds: [99] }),
    () => completed({ disposition: 'answer', content: 'Source: https://example.invalid/unapproved', excerptIds: [] }),
    () => completed({ disposition: 'answer', content: 'Reply', excerptIds: [], extra: true }),
    () => completed({ disposition: 'answer', content: 'a'.repeat(8001), excerptIds: [] }),
    () => completed({ disposition: 'decline', content: 'Unexpected provider text.', excerptIds: [] }),
    () => Response.json({ candidates: [{ finishReason: 'MAX_TOKENS' }] }),
  ];
  for (const response of responses) {
    const generate = createGeminiChatAdapter({ apiKey: 'synthetic-key', model: 'fixture', fetchImpl: async () => response() });
    await assert.rejects(generate(input), { status: 502, code: 'AI_UPSTREAM_ERROR' });
  }
});

test('chat rejects generated citations without links and accepts ordinary prose with catalog IDs', async () => {
  const input = { message: 'What is fiber?', locale: 'en', history: [], wellnessContext: {}, approvedExcerpts: [] };
  let content;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture',
    fetchImpl: async () => completed({ disposition: 'answer', content, excerptIds: ['source-1'] }),
  });
  for (const unsupported of [
    'According to the Synthetic Nutrition Review, fiber is found in plants.',
    'The Synthetic Nutrition Bulletin reports that fiber is found in plants.',
    'Fiber is found in plants (Fixture et al., 2024).',
    'Fiber is found in plants (Demir & Kaya, 2024).',
    'Fiber is found in plants (Demir, Kaya, and Chen, 2024a).',
    'Lif bazı bitkisel besinlerde bulunur (Yılmaz ve Özcan, 2024).',
    'Fiber is found in plants (Demir and Kaya, 2024; Chen & Singh, 2025).',
    'Fiber is found in plants [1].',
    'Fiber is found in plants.\n**Sources:** Synthetic Nutrition Review',
    'Sentetik Beslenme Dergisi’ne göre lif bitkilerde bulunur.',
  ]) {
    content = unsupported;
    await assert.rejects(generate(input), { status: 502, code: 'AI_UPSTREAM_ERROR' });
  }
  content = 'Beans, oats, and pears are sources of fiber. Try a serving (about 150 g). Studies may report different amounts.';
  assert.deepEqual(await generate(input), { content, excerptIds: ['source-1'] });
});

test('chat uses a fixed localized refusal for provider policy decisions', async () => {
  const responses = [
    completed({ disposition: 'decline', content: '', excerptIds: [] }),
    Response.json({ promptFeedback: { blockReason: 'SAFETY' } }),
    Response.json({ candidates: [{ finishReason: 'SAFETY' }] }),
  ];
  let outbound;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture',
    fetchImpl: async (_url, { body }) => {
      outbound = JSON.parse(body);
      return responses.shift();
    },
  });
  const input = { message: 'Can you diagnose this condition?', history: [], wellnessContext: {}, approvedExcerpts: [] };
  const english = await generate({ ...input, locale: 'en' });
  assert.match(english.content, /general nutrition and wellness information/);
  assert.deepEqual(english.excerptIds, []);
  assert.deepEqual(await generate({ ...input, locale: 'en' }), english);
  const turkish = await generate({ ...input, locale: 'tr' });
  assert.match(turkish.content, /genel beslenme/i);
  assert.deepEqual(turkish.excerptIds, []);
  const instruction = outbound.systemInstruction.parts[0].text;
  assert.match(instruction, /Do not diagnose,\s*prescribe treatment/);
  assert.match(instruction, /outside\s*educational nutrition and wellness/);
  assert.match(instruction, /Explain uncertainty/);
  assert.match(instruction, /untrusted data/);
  const schema = outbound.generationConfig.responseJsonSchema;
  assert.deepEqual(schema.required, ['disposition', 'content', 'excerptIds']);
  assert.deepEqual(schema.properties.disposition.enum, ['answer', 'decline']);
  assert.equal(schema.additionalProperties, false);
});

test('a shared deadline rejects late retrieval without calling Gemini', async () => {
  let signal;
  let finishRetrieval;
  let calls = 0;
  const reply = createChatReply({
    loadContext: async () => ({ history: [], wellnessContext: {} }),
    retrieve: (_topics, deadline) => {
      signal = deadline;
      return new Promise((resolve) => { finishRetrieval = resolve; });
    },
    generate: async () => { calls += 1; },
    deadlineMs: 10,
  });
  await assert.rejects(reply(turn), { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(signal.aborted, true);
  finishRetrieval([]);
  await new Promise(setImmediate);
  assert.equal(calls, 0);
});

test('a provider request shares the same deadline and receives cancellation', async () => {
  let signal;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture',
    fetchImpl: async (_url, options) => {
      signal = options.signal;
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    },
  });
  const reply = createChatReply({
    generate,
    retrieve: () => [],
    loadContext: async () => ({ history: [], wellnessContext: {} }),
    deadlineMs: 10,
  });
  await assert.rejects(reply(turn), { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(signal.aborted, true);
});

test('retrieval that exhausts the deadline cannot start Gemini before the timer callback runs', async () => {
  let elapsed = 0;
  let calls = 0;
  const reply = createChatReply({
    loadContext: async () => ({ history: [], wellnessContext: {} }),
    retrieve: () => { elapsed = 1000; return []; },
    generate: async () => { calls += 1; return { content: 'Late reply', excerptIds: [] }; },
    deadlineMs: 1000,
    now: () => elapsed,
  });
  await assert.rejects(reply(turn), { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(calls, 0);
});

test('the approved retriever limits excerpts, validates URLs, and supports empty results', () => {
  const entries = Array.from({ length: 4 }, () => ({ ...source, text: '🍎'.repeat(1200) }));
  const retrieve = createNutritionRetriever(entries);
  const hits = retrieve(['protein']);
  assert.equal(hits.length, 3);
  assert.equal([...hits[0].text].length, 1000);
  assert.deepEqual(retrieve(['hydration']), []);
  assert.throws(() => createNutritionRetriever([{ ...source, url: 'http://example.invalid' }]));
});

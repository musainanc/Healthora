import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readGeminiSettings } from '../src/config/gemini.js';
import {
  createGeminiChatAdapter, createGeminiStructuredGenerator, resetModelCooldowns, thinkingLevelFor,
} from '../src/services/gemini-chat.service.js';

const completed = (output) => Response.json({ candidates: [{
  finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] },
}] });

test('the default model chain puts the newest stable Flash model first and Flash-Lite last', () => {
  assert.deepEqual(readGeminiSettings({ GEMINI_API_KEY: 'synthetic-key' }).models,
    ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite']);
  // Deployments can still choose their own chain.
  assert.deepEqual(readGeminiSettings({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-x', GEMINI_FALLBACK_MODELS: '' }).models,
    ['gemini-x']);
});

test('Pro models get their lowest supported thinking level instead of minimal', () => {
  assert.equal(thinkingLevelFor('gemini-3.1-pro-preview', 'minimal'), 'low');
  assert.equal(thinkingLevelFor('gemini-3.8-flash', 'minimal'), 'minimal');
  assert.equal(thinkingLevelFor('gemini-3.8-flash', 'medium'), 'medium');
  assert.equal(thinkingLevelFor('gemini-3.8-flash', 'unsupported'), 'minimal');
});

test('chat replies reason at medium level with room for thinking tokens', async () => {
  resetModelCooldowns();
  let config;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', models: ['gemini-3.8-flash'], retryDelayMs: 0,
    fetchImpl: async (_url, { body }) => {
      config = JSON.parse(body).generationConfig;
      return completed({ disposition: 'answer', content: 'Synthetic answer.', excerptIds: [], planChangeRequest: '' });
    },
  });
  await generate({ message: 'Hi', locale: 'en', history: [], wellnessContext: {}, approvedExcerpts: [] });
  assert.deepEqual(config.thinkingConfig, { thinkingLevel: 'medium' });
  assert.ok(config.maxOutputTokens >= 8192);
});

test('a generator default thinking level applies unless the call chooses one', async () => {
  resetModelCooldowns();
  const levels = [];
  const generate = createGeminiStructuredGenerator({
    apiKey: 'synthetic-key', models: ['gemini-3.8-flash'], retryDelayMs: 0, thinkingLevel: 'low',
    fetchImpl: async (_url, { body }) => {
      levels.push(JSON.parse(body).generationConfig.thinkingConfig.thinkingLevel);
      return completed({ ok: true });
    },
  });
  await generate({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10 });
  await generate({ instruction: 'x', input: {}, schema: {}, maxOutputTokens: 10, thinkingLevel: 'high' });
  assert.deepEqual(levels, ['low', 'high']);
});

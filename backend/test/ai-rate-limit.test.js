import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAiRateLimit } from '../src/middleware/ai-rate-limit.js';

test('AI quotas are isolated by verified account and operation and reset at expiry', () => {
  let instant = 0;
  const consume = createAiRateLimit({ limits: { chat: 2, plan: 1, pdf: 1 }, now: () => instant });
  assert.equal(consume('chat', '1'), 0);
  assert.equal(consume('chat', '1'), 0);
  assert.equal(consume('chat', '1'), 60);
  assert.equal(consume('chat', '2'), 0);
  assert.equal(consume('plan', '1'), 0);
  assert.equal(consume('plan', '1'), 60);
  assert.equal(consume('pdf', '1'), 0);
  instant = 59_999;
  assert.equal(consume('chat', '1'), 1);
  instant = 60_000;
  assert.equal(consume('chat', '1'), 0);
  assert.equal(consume('plan', '1'), 0);
});

test('the quota registry refuses new entries at capacity and frees expired entries', () => {
  let instant = 0;
  const consume = createAiRateLimit({ limits: { pdf: 2 }, maxAccounts: 1, now: () => instant });
  assert.equal(consume('pdf', '1'), 0);
  assert.equal(consume('pdf', '2'), 60);
  assert.equal(consume('pdf', '1'), 0);
  instant = 60_000;
  assert.equal(consume('pdf', '2'), 0);
});

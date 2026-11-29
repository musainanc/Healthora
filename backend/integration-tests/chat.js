import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { createChatContextLoader } from '../src/services/chat-context.service.js';
import { createChatReply } from '../src/services/chat-reply.service.js';
import { createGeminiChatAdapter, labDisclaimers } from '../src/services/gemini-chat.service.js';
import { createNutritionRetriever } from '../src/services/nutrition-retrieval.service.js';
import { calculateNutritionTargets } from '../src/services/nutrition-targets.service.js';
import { localTestConnectionString } from './local-database.js';

async function chatFixture(t, generateReply, { buildReply } = {}) {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const pool = new pg.Pool({ connectionString, options: '-c role=service_role' });
  const suffix = randomUUID();
  const users = { alice: `chat-alice-${suffix}`, bob: `chat-bob-${suffix}` };
  const app = createApp({
    allowedOrigins: [], pool, generateReply: buildReply ? buildReply(pool) : generateReply,
    verifyIdToken: async (token) => ({ uid: users[token] }),
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      if (server.listening) {
        server.closeAllConnections();
        await new Promise((resolve) => server.close(resolve));
      }
      await pool.query('DELETE FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [Object.values(users)]);
    } finally {
      await pool.end();
    }
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;

  async function request(path, { caller = 'alice', method = 'GET', body } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: { Authorization: `Bearer ${caller}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    });
    const retryAfter = response.headers.get('Retry-After');
    return { status: response.status, body: await response.json(), ...(retryAfter && { retryAfter }) };
  }

  for (const caller of Object.keys(users)) {
    assert.equal((await request('/auth/bootstrap', { caller, method: 'POST' })).status, 200);
  }
  const conversations = '/ai/conversations';
  async function create(body = {}) {
    const result = await request(conversations, { method: 'POST', body });
    assert.equal(result.status, 201, JSON.stringify(result.body));
    assert.match(result.body.conversation.id, /^[1-9][0-9]*$/);
    return result.body.conversation;
  }
  const send = (id, requestId, content, caller) => request(`${conversations}/${id}/messages`, {
    method: 'POST', caller, body: { requestId, content },
  });
  const history = (id, query = '', caller) => request(`${conversations}/${id}/messages${query}`, { caller });
  const remove = (id, caller) => request(`${conversations}/${id}`, { caller, method: 'DELETE' });
  return { conversations, create, request, send, history, remove, pool };
}

test('G28 gates new chat generations per owner while preserving replays and ownership', async (t) => {
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  let calls = 0;
  const chat = await chatFixture(t, async ({ content }) => {
    calls += 1;
    if (content === 'Pending fixture') {
      started.resolve();
      await release.promise;
    }
    if (content === 'Failed fixture') throw new Error('Synthetic upstream failure');
    return 'Synthetic reply.';
  });
  const { id } = await chat.create();
  assert.equal((await chat.send(id, 'failed', 'Failed fixture')).status, 502);
  for (let index = 0; index < 18; index += 1) {
    assert.equal((await chat.send(id, `fixture-${index}`, 'Fixture reply')).status, 201);
  }
  const pending = chat.send(id, 'pending', 'Pending fixture');
  try {
    await Promise.race([started.promise, pending.then(() => assert.fail('The pending generation did not start'))]);
    const rejected = await chat.send(id, 'over-quota', 'Fixture reply');
    assert.equal(rejected.status, 429);
    assert.equal(rejected.body.error.code, 'AI_RATE_LIMITED');
    assert.match(rejected.retryAfter, /^[1-9]\d*$/);
    assert.equal((await chat.send(id, 'failed', 'Failed fixture')).status, 429);
    assert.equal((await chat.send(id, 'pending', 'Pending fixture')).status, 202);
    assert.equal((await chat.send(id, 'fixture-1', 'Fixture reply')).status, 200);
    assert.equal((await chat.send(id, 'foreign', 'Fixture reply', 'bob')).status, 404);
    const bob = await chat.request('/ai/conversations', { caller: 'bob', method: 'POST', body: {} });
    assert.equal((await chat.send(bob.body.conversation.id, 'bob-turn', 'Fixture reply', 'bob')).status, 201);
    const history = await chat.history(id, '?limit=100');
    assert.equal(history.body.messages.length, 40);
    assert.equal(history.body.messages[1].status, 'failed');
    assert.ok(history.body.messages.every(({ requestId }) => requestId !== 'over-quota'));
    assert.equal(calls, 21);
  } finally {
    release.resolve();
    assert.equal((await pending).status, 201);
  }
});

test('G28 stores a localized refusal and preserves the active plan', async (t) => {
  const chat = await chatFixture(t, undefined, {
    buildReply: (pool) => createChatReply({
      loadContext: createChatContextLoader(pool), retrieve: () => [],
      generate: createGeminiChatAdapter({
        apiKey: 'synthetic-key', model: 'fixture',
        fetchImpl: async () => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{
          text: JSON.stringify({ disposition: 'decline', content: '', excerptIds: [], planChangeRequest: '' }),
        }] } }] }),
      }),
    }),
  });
  const saved = await chat.request('/plans', { method: 'POST', body: {
    clientRequestId: 'g28-plan',
    plan: {
      title: 'G28 fixture',
      days: Array.from({ length: 21 }, (_, index) => ({
        dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
      })),
    },
  } });
  assert.equal(saved.status, 201);
  const planPath = `/plans/${saved.body.plan.id}`;
  assert.equal((await chat.request(`${planPath}/activate`, { method: 'POST' })).status, 200);
  const active = await chat.request(planPath);
  const { id } = await chat.create();
  const reply = await chat.send(id, 'scope-refusal', 'Can you diagnose me?');
  assert.equal(reply.status, 201);
  assert.match(reply.body.assistantMessage.content, /^Genel beslenme/);
  assert.equal(reply.body.assistantMessage.sourceReferences, null);
  assert.equal(reply.body.planRevision, undefined);
  assert.deepEqual((await chat.history(id)).body.messages[1], reply.body.assistantMessage);
  assert.deepEqual(await chat.request(planPath), active);
});

test('G15 uses caller-owned context and persists citations across replay and history reads', async (t) => {
  const title = 'Synthetic approved nutrition source';
  const url = 'https://example.invalid/nutrition';
  const retrieved = createNutritionRetriever([{ topics: ['energy'], title, url, text: 'Synthetic guidance.' }]);
  const upstreamCalls = [];
  const logs = [];
  t.mock.method(console, 'info', (line) => logs.push(line));
  const chat = await chatFixture(t, undefined, {
    buildReply: (pool) => createChatReply({
      loadContext: createChatContextLoader(pool),
      retrieve: retrieved,
      generate: createGeminiChatAdapter({
        apiKey: 'synthetic-key', model: 'fixture',
        fetchImpl: async (_url, { body }) => {
          const request = JSON.parse(body);
          upstreamCalls.push(JSON.parse(request.contents[0].parts[0].text));
          return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{
            text: JSON.stringify({ disposition: 'answer', content: 'Synthetic Gemini reply.', excerptIds: ['source-1'], planChangeRequest: '' }),
          }] } }] });
        },
      }),
    }),
  });
  for (const [caller, heightCm, email] of [['alice', 180, 'alice@example.invalid'], ['bob', 185, 'bob@example.invalid']]) {
    const profile = await chat.request('/profile', {
      caller, method: 'PUT', body: {
        birthDate: '2000-02-29', heightCm, sexForCalculation: 'female', activityLevel: 'sedentary',
        goalType: 'maintenance', dietaryPreferences: { email, allergies: ['peanuts'] },
      },
    });
    assert.equal(profile.status, 200);
  }
  const { id } = await chat.create();
  assert.equal((await chat.request('/weights', { method: 'POST', body: { weightKg: 80 } })).status, 201);
  await chat.pool.query(`
    INSERT INTO public.ai_messages (conversation_id, sequence_number, role, content, status)
    SELECT $1, n, CASE WHEN n % 2 = 0 THEN 'assistant' ELSE 'user' END,
           CASE WHEN n = 14 THEN '' ELSE 'Fixture turn ' || n END,
           CASE WHEN n = 14 THEN 'failed' ELSE 'completed' END
    FROM generate_series(1, 15) AS n`, [id]);

  const metrics = await chat.request('/metrics');
  assert.equal(metrics.status, 200);
  assert.ok(metrics.body.targetKcalPerDay > 0);
  const body = { content: 'Günde kaç kalori almalıyım?', requestId: 'g15-reply', locale: 'tr' };
  const path = `/ai/conversations/${id}/messages`;
  const foreign = await chat.request(path, { caller: 'bob', method: 'POST', body });
  assert.equal(foreign.status, 404);
  assert.equal(upstreamCalls.length, 0);

  const sent = await chat.request(path, { method: 'POST', body });
  assert.equal(sent.status, 201);
  assert.equal(sent.body.assistantMessage.content, 'Synthetic Gemini reply.');
  assert.deepEqual(sent.body.assistantMessage.sourceReferences, [{ title, url }]);
  assert.equal(upstreamCalls.length, 1);
  const { history, locale, wellnessContext, approvedExcerpts } = upstreamCalls[0];
  assert.equal(locale, 'tr');
  assert.equal(history.length, 12);
  assert.equal(history[0].content, 'Fixture turn 3');
  assert.equal(history.at(-1).content, 'Fixture turn 15');
  assert.ok(history.every(({ content }) => content !== body.content && content !== 'Fixture turn 14'));
  const { ageYears, ...energyContext } = wellnessContext;
  assert.equal(energyContext.targetKcalPerDay, metrics.body.targetKcalPerDay);
  assert.ok(Number.isInteger(ageYears));
  assert.deepEqual(energyContext, {
    weightKg: 80, heightCm: 180, goalType: 'maintenance',
    sexForCalculation: 'female', activityLevel: 'sedentary', bmrKcalPerDay: metrics.body.bmrKcalPerDay,
    maintenanceKcalPerDay: metrics.body.maintenanceKcalPerDay, targetKcalPerDay: metrics.body.targetKcalPerDay,
    // The caller's own stored profile and weight determine the macronutrient targets.
    nutritionTargets: calculateNutritionTargets(
      { goalType: 'maintenance', activityLevel: 'sedentary', heightCm: 180 }, 80, metrics.body.targetKcalPerDay),
  });
  assert.equal(energyContext.nutritionTargets.proteinG.target, 96);
  assert.deepEqual(approvedExcerpts, [{ id: 'source-1', text: 'Synthetic guidance.' }]);
  assert.doesNotMatch(JSON.stringify(upstreamCalls[0]), /example\.invalid|2000-02-29|"userId"|"conversationId"/);

  const replay = await chat.request(path, { method: 'POST', body });
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body.assistantMessage.sourceReferences, [{ title, url }]);
  assert.equal(upstreamCalls.length, 1);
  const loaded = await chat.history(id, '?afterSequence=15');
  assert.deepEqual(loaded.body.messages.at(-1).sourceReferences, [{ title, url }]);
  assert.equal((await chat.history(id, '?afterSequence=15', 'bob')).status, 404);
  const personal = await chat.request(path, {
    method: 'POST',
    body: { content: 'Günlük kalori ihtiyacım ne kadar?', requestId: 'g15-personal-need', locale: 'tr' },
  });
  assert.equal(personal.status, 201);
  assert.equal(upstreamCalls[1].wellnessContext.targetKcalPerDay, metrics.body.targetKcalPerDay);
  const general = await chat.send(id, 'g15-general', 'Bir yetişkin günde kaç kalori almalı?');
  assert.equal(general.status, 201);
  assert.equal(upstreamCalls.length, 3);
  assert.deepEqual(upstreamCalls[2].wellnessContext, {});
  assert.ok(logs.length > 0);
  assert.doesNotMatch(logs.join('\n'), /g15-reply|g15-personal-need|g15-general|kalori|example\.invalid|Synthetic Gemini reply/);
});

test('G15 selects the requested day from the caller’s active plan without exposing plan identifiers', async (t) => {
  const observed = [];
  const chat = await chatFixture(t, undefined, {
    buildReply: (pool) => createChatReply({
      loadContext: createChatContextLoader(pool, () => new Date('2026-11-22T12:00:00Z')),
      retrieve: () => [],
      generate: async ({ wellnessContext }) => {
        observed.push(wellnessContext);
        return { content: 'Synthetic reply.', excerptIds: [] };
      },
    }),
  });
  const { id } = await chat.create();
  const { rows: [{ userId }] } = await chat.pool.query('SELECT user_id AS "userId" FROM public.ai_conversations WHERE id = $1', [id]);
  const client = await chat.pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: [{ planId }] } = await client.query(`
      INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id)
      VALUES ($1, 'Synthetic plan', 'saved', 'g15-plan') RETURNING id AS "planId"`, [userId]);
    await client.query(`INSERT INTO public.plan_days (plan_id, day_number) SELECT $1, n FROM generate_series(1, 21) AS n`, [planId]);
    await client.query(`
      INSERT INTO public.plan_meals (plan_day_id, meal_type, title)
      SELECT id, 'breakfast', 'Fixture meal ' || day_number FROM public.plan_days WHERE plan_id = $1`, [planId]);
    await client.query(`UPDATE public.nutrition_plans SET status = 'active', start_date = '2026-11-22',
      active_from = '2026-11-22' WHERE id = $1`, [planId]);
    await client.query('COMMIT');
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
  const sent = await chat.send(id, 'plan-day', 'What is in my meal plan on day 4?');
  const turkish = await chat.send(id, 'plan-day-tr', 'Planımın 4.gününde ne var?');
  const today = await chat.send(id, 'plan-today-tr', 'Bugünkü menümde ne var?');
  const tomorrow = await chat.send(id, 'plan-tomorrow', 'What is in my meal plan tomorrow?');
  const generic = await chat.send(id, 'generic', 'What plant sources of protein should I eat?');
  assert.equal(sent.status, 201);
  assert.equal(turkish.status, 201);
  assert.equal(today.status, 201);
  assert.equal(tomorrow.status, 201);
  assert.equal(generic.status, 201);
  assert.equal(sent.body.assistantMessage.sourceReferences, null);
  const day = (dayNumber) => ({ activePlan: { dayNumber, meals: [{ mealType: 'breakfast', title: `Fixture meal ${dayNumber}` }] } });
  assert.deepEqual(observed, [day(4), day(4), day(1), day(2), {}]);
});

test('G15 returns safe provider failures and stores the corresponding failed assistant turns', async (t) => {
  const attempts = [];
  const chat = await chatFixture(t, undefined, {
    buildReply: (pool) => createChatReply({
      loadContext: createChatContextLoader(pool),
      retrieve: () => [], deadlineMs: 1_000,
      // Retry transient failures immediately so the test distinguishes provider errors from timeouts.
      generate: createGeminiChatAdapter({
        apiKey: 'synthetic-key', model: 'fixture', retryDelayMs: 0,
        fetchImpl: async (_url, { body, signal }) => {
          const { message } = JSON.parse(JSON.parse(body).contents[0].parts[0].text);
          attempts.push(message);
          if (message === 'Unavailable') return new Response('Synthetic detail', { status: 503 });
          if (message === 'Malformed') return new Response('Synthetic malformed JSON');
          return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
        },
      }),
    }),
  });
  const { id } = await chat.create();
  const unavailable = await chat.send(id, 'g15-502', 'Unavailable');
  const malformed = await chat.send(id, 'g15-json', 'Malformed');
  const timeout = await chat.send(id, 'g15-504', 'Timeout');
  assert.equal(unavailable.status, 502);
  assert.equal(unavailable.body.error.code, 'AI_UPSTREAM_FAILED');
  assert.equal(unavailable.body.error.details, null);
  assert.deepEqual(malformed, unavailable);
  assert.equal(timeout.status, 504);
  assert.equal(timeout.body.error.code, 'AI_TIMEOUT');
  assert.deepEqual(attempts, ['Unavailable', 'Unavailable', 'Malformed', 'Malformed', 'Timeout']);
  const loaded = await chat.history(id);
  const assistants = loaded.body.messages.filter(({ role }) => role === 'assistant');
  assert.equal(assistants.length, 3);
  assert.ok(assistants.every(({ content, status, sourceReferences }) => content === '' && status === 'failed' && sourceReferences === null));
});

test('conversations, messages and deletion are scoped to the verified owner', async (t) => {
  const chat = await chatFixture(t, async ({ content }) => `Reply to ${content}`);
  const older = await chat.create();
  const { id, title } = await chat.create({ title: '  Synthetic conversation  ' });
  assert.equal(older.title, null);
  assert.equal(title, 'Synthetic conversation');
  const bobList = await chat.request(`${chat.conversations}?userId=${id}`, { caller: 'bob' });
  assert.deepEqual(bobList, { status: 200, body: { conversations: [] } });
  assert.deepEqual(await chat.history(id), { status: 200, body: { messages: [], nextAfterSequence: null } });
  const absent = await chat.history('9223372036854775807');
  assert.deepEqual(absent, apiContract.responses.notFound);
  assert.deepEqual(await chat.history(id, '', 'bob'), absent);
  assert.deepEqual(await chat.send(id, 'forged', 'Hello', 'bob'), absent);
  assert.deepEqual(await chat.remove(id, 'bob'), absent);
  assert.equal((await chat.send(older.id, 'hello', 'Hello')).status, 201);
  const ownList = await chat.request(chat.conversations);
  assert.deepEqual(ownList.body.conversations.map((conversation) => conversation.id), [older.id, id]);
  assert.deepEqual(await chat.remove(older.id), { status: 200, body: { id: older.id } });
  assert.deepEqual(await chat.history(older.id), absent);
  const { rowCount } = await chat.pool.query('SELECT id FROM public.ai_messages WHERE conversation_id = $1', [older.id]);
  assert.equal(rowCount, 0);
});

test('conversation renames are scoped to the owner and keep the activity order', async (t) => {
  const chat = await chatFixture(t, async ({ content }) => `Reply to ${content}`);
  const first = await chat.create({ title: 'First' });
  const second = await chat.create();
  const rename = (id, body, caller) => chat.request(`${chat.conversations}/${id}`, { method: 'PATCH', body, caller });
  const absent = await chat.history('9223372036854775807');

  const renamed = await rename(first.id, { title: '  Lab questions  ' });
  assert.equal(renamed.status, 200, JSON.stringify(renamed.body));
  assert.deepEqual(renamed.body.conversation, { ...first, title: 'Lab questions' });
  assert.deepEqual(await rename(first.id, { title: 'Taken over' }, 'bob'), absent);
  assert.deepEqual(await rename('9223372036854775807', { title: 'Missing' }), absent);
  assert.equal((await rename(first.id, { title: '   ' })).status, 422);
  assert.equal((await rename(first.id, { title: 'x'.repeat(121) })).status, 422);
  const cleared = await rename(second.id, { title: null });
  assert.equal(cleared.body.conversation.title, null);

  const list = await chat.request(chat.conversations);
  assert.deepEqual(list.body.conversations.map(({ id, title }) => [id, title]), [[second.id, null], [first.id, 'Lab questions']]);
  const { rows } = await chat.pool.query('SELECT title FROM public.ai_conversations WHERE id = $1', [first.id]);
  assert.equal(rows[0].title, 'Lab questions');
});

test('concurrent distinct and duplicate turns retain unique ordered positions and paginate', async (t) => {
  const generated = [];
  const chat = await chatFixture(t, async ({ content }) => {
    generated.push(content);
    return `Reply to ${content}`;
  });
  const { id } = await chat.create();
  const [results, foreignSend, foreignDelete] = await Promise.all([
    Promise.all([
      chat.send(id, 'first', 'One'),
      chat.send(id, 'first', ' One '),
      chat.send(id, 'second', 'Two'),
      chat.send(id, 'third', 'Three'),
    ]),
    chat.send(id, 'first', 'Foreign content', 'bob'),
    chat.remove(id, 'bob'),
  ]);
  assert.deepEqual(foreignSend, apiContract.responses.notFound);
  assert.deepEqual(foreignDelete, apiContract.responses.notFound);
  assert.equal(results.filter(({ status }) => status === 201).length, 3);
  assert.ok(results.every(({ status }) => [200, 201, 202].includes(status)), JSON.stringify(results));
  assert.deepEqual(generated.toSorted(), ['One', 'Three', 'Two']);
  assert.equal((await chat.send(id, 'first', 'Different content')).status, 409);
  const replay = await chat.send(id, 'first', 'One');
  assert.equal(replay.status, 200);
  assert.equal(replay.body.assistantMessage.content, 'Reply to One');
  assert.equal(replay.body.assistantMessage.sourceReferences, null);

  const first = (await chat.history(id, '?limit=3')).body;
  assert.equal(first.nextAfterSequence, 3);
  const last = (await chat.history(id, '?afterSequence=3&limit=3')).body;
  assert.equal(last.nextAfterSequence, null);
  const messages = [...first.messages, ...last.messages];
  assert.deepEqual(messages.map((message) => message.sequenceNumber), [1, 2, 3, 4, 5, 6]);
  for (let position = 0; position < messages.length; position += 2) {
    const [user, assistant] = messages.slice(position, position + 2);
    assert.equal(user.role, 'user');
    assert.equal(assistant.role, 'assistant');
    assert.equal(user.requestId, assistant.requestId);
    assert.equal(assistant.content, `Reply to ${user.content}`);
    assert.equal(assistant.status, 'completed');
  }
});

test('a failed assistant reply retries in place and a pending retry is not duplicated', async (t) => {
  const entered = Promise.withResolvers();
  const finish = Promise.withResolvers();
  t.after(() => finish.resolve('Synthetic retry reply'));
  let attempts = 0;
  const chat = await chatFixture(t, async () => {
    attempts += 1;
    if (attempts === 1) throw new Error('Synthetic adapter failure');
    entered.resolve();
    return finish.promise;
  });
  const { id } = await chat.create();
  assert.equal((await chat.send(id, 'retry', 'Hello')).status, 502);
  const failed = (await chat.history(id)).body.messages;
  assert.deepEqual(failed.map(({ status, content }) => [status, content]), [['completed', 'Hello'], ['failed', '']]);

  const retry = chat.send(id, 'retry', 'Hello');
  await Promise.race([entered.promise, retry.then((result) => assert.fail(JSON.stringify(result)))]);
  const duplicate = await chat.send(id, 'retry', 'Hello');
  assert.equal(duplicate.status, 202);
  const pending = (await chat.history(id, '?afterSequence=1')).body.messages;
  assert.deepEqual(pending.map(({ status, content }) => [status, content]), [['pending', '']]);
  finish.resolve('Synthetic retry reply');
  const completed = await retry;
  assert.equal(completed.status, 200);
  assert.equal(completed.body.userMessage.id, failed[0].id);
  assert.equal(completed.body.assistantMessage.id, failed[1].id);
  assert.equal(completed.body.assistantMessage.status, 'completed');
  assert.equal(attempts, 2);
});

test('a reply that finishes after deletion cannot re-create the conversation or messages', async (t) => {
  const entered = Promise.withResolvers();
  const finish = Promise.withResolvers();
  t.after(() => finish.resolve('Late synthetic reply'));
  const chat = await chatFixture(t, async () => {
    entered.resolve();
    return finish.promise;
  });
  const { id } = await chat.create();
  const send = chat.send(id, 'late', 'Hello');
  await Promise.race([entered.promise, send.then((result) => assert.fail(JSON.stringify(result)))]);
  assert.equal((await chat.remove(id)).status, 200);
  finish.resolve('Late synthetic reply');
  assert.equal((await send).status, 404);
  assert.equal((await chat.history(id)).status, 404);
  const { rowCount } = await chat.pool.query('SELECT id FROM public.ai_messages WHERE conversation_id = $1', [id]);
  assert.equal(rowCount, 0);
});

test('an unconfigured adapter returns a service error without accepting messages', async (t) => {
  const chat = await chatFixture(t);
  const { id } = await chat.create();
  const result = await chat.send(id, 'no-adapter', 'Hello');
  assert.equal(result.status, 503);
  assert.equal(result.body.error.code, 'CHAT_UNAVAILABLE');
  assert.deepEqual((await chat.history(id)).body.messages, []);
  assert.equal((await chat.send(id, 'no-adapter', 'Hello', 'bob')).status, 404);
});

test('timed-out and unusable replies leave safe failed messages', async (t) => {
  const chat = await chatFixture(t, async ({ requestId }) => {
    if (requestId === 'timeout') throw new DOMException('Synthetic provider details', 'TimeoutError');
    return '   ';
  });
  const { id } = await chat.create();
  const timeout = await chat.send(id, 'timeout', 'Hello');
  assert.equal(timeout.status, 504);
  assert.equal(timeout.body.error.code, 'AI_TIMEOUT');
  assert.doesNotMatch(timeout.body.error.message, /provider details/);
  assert.equal((await chat.send(id, 'empty', 'Hello')).status, 502);
  const { messages } = (await chat.history(id)).body;
  assert.deepEqual(messages.filter(({ role }) => role === 'assistant')
    .map(({ status, content }) => [status, content]), [['failed', ''], ['failed', '']]);
});

test('the latest lab interpretation stays in context for its owner after leaving the history window', async (t) => {
  const inputs = [];
  let nextContent;
  const chat = await chatFixture(t, undefined, {
    buildReply: (pool) => createChatReply({
      loadContext: createChatContextLoader(pool), retrieve: () => [],
      generate: createGeminiChatAdapter({
        apiKey: 'synthetic-key', model: 'fixture',
        fetchImpl: async (_url, { body }) => {
          inputs.push(JSON.parse(JSON.parse(body).contents[0].parts[0].text));
          const content = nextContent ?? 'Synthetic follow-up.';
          nextContent = undefined;
          return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{
            text: JSON.stringify({ disposition: 'answer', content, excerptIds: [], planChangeRequest: '' }),
          }] } }] });
        },
      }),
    }),
  });
  // A stored lab reply ends with the server notice, the same marker a PDF turn leaves.
  const { id } = await chat.create();
  nextContent = `**Lab summary:**\n* Synthetic kidney finding.\n\n${labDisclaimers.en}`;
  assert.equal((await chat.send(id, 'lab-reply', 'Synthetic report question')).status, 201);
  nextContent = `Older synthetic reading.\n\n${labDisclaimers.tr}`;
  const other = await chat.create();
  assert.equal((await chat.send(other.id, 'other-lab', 'Synthetic question')).status, 201);

  for (let turn = 0; turn < 7; turn += 1) {
    assert.equal((await chat.send(id, `follow-up-${turn}`, `Synthetic follow-up ${turn}`)).status, 201);
  }
  // Six turns still hold the lab reply in the 12-message window; the seventh turn does not.
  assert.equal(inputs[7].earlierLabSummary, undefined);
  assert.ok(inputs[7].history.some(({ content }) => content.includes('Synthetic kidney finding')));
  assert.ok(!inputs[8].history.some(({ content }) => content.includes('Synthetic kidney finding')));
  assert.equal(inputs[8].earlierLabSummary, '**Lab summary:**\n* Synthetic kidney finding.');

  // Bob never receives Alice's reading.
  const bob = await chat.request('/ai/conversations', { caller: 'bob', method: 'POST', body: {} });
  for (let turn = 0; turn < 7; turn += 1) {
    assert.equal((await chat.send(bob.body.conversation.id, `bob-${turn}`, 'Synthetic question', 'bob')).status, 201);
  }
  assert.ok(inputs.slice(9).every(({ earlierLabSummary }) => earlierLabSummary === undefined));
});

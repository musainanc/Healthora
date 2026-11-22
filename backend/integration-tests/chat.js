import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { localTestConnectionString } from './local-database.js';

async function chatFixture(t, generateReply) {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const pool = new pg.Pool({ connectionString, options: '-c role=service_role' });
  const suffix = randomUUID();
  const users = { alice: `chat-alice-${suffix}`, bob: `chat-bob-${suffix}` };
  const app = createApp({
    allowedOrigins: [], pool, generateReply,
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
    return { status: response.status, body: await response.json() };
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

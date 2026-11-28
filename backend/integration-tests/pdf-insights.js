import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiRequestLimits } from '../src/middleware/ai-rate-limit.js';
import { labDisclaimers } from '../src/services/gemini-chat.service.js';
import { readLabResults } from '../src/services/pdf-insights.service.js';
import { syntheticPdf, tableItems } from '../test/helpers/pdf-fixture.js';
import { accountFixture } from './account-fixture.js';

// Synthetic report: invented person, identifier and values.
const report = (vitaminC = '0,2') => syntheticPdf({ pageItems: [tableItems([
  ['Hasta Adı', 'Synthetic Patient Secret'],
  ['Document note', 'Synthetic instruction canary'],
  ['No', 'Test Adı', 'Sonuç', 'Birim', 'Referans'],
  ['1', 'HEMOGLOBİN (HGB)', '13,5', 'g/dL', '12,0 - 17,5'],
  ['2', 'C Vitamini', vitaminC, 'mg/dL', '0,4 - 2,0'],
])] });

test('G27 a PDF attached to an owned chat message reaches only that reply and is never stored', async (t) => {
  const logs = [];
  t.mock.method(console, 'info', (message) => logs.push(message));
  const turns = [];
  let beforeReply;
  let overrideReply;
  const { base, alice, bob, admin } = await accountFixture(t, 'g27', undefined, {
    readPdf: (pdf, locale) => readLabResults(pdf, locale),
    async generateReply(turn) {
      turns.push(turn);
      await beforeReply?.();
      if (overrideReply) return overrideReply;
      const low = turn.labResults?.filter(({ status, nutrient }) => nutrient && status === 'low').map(({ test }) => test);
      return { content: low?.length ? `Synthetic food ideas for ${low.join(', ')}.` : 'Synthetic reply.', sourceReferences: [] };
    },
  });
  async function request(path, { caller = alice, method = 'GET', body, json = false } = {}) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (json) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body, signal: AbortSignal.timeout(5000) });
    return { status: response.status, body: await response.json() };
  }
  for (const caller of [alice, bob]) {
    assert.equal((await request('/auth/bootstrap', { caller, method: 'POST' })).status, 200);
  }
  const create = async (caller = alice) => {
    const result = await request('/ai/conversations', { caller, method: 'POST', body: '{}', json: true });
    assert.equal(result.status, 201);
    return result.body.conversation.id;
  };
  const send = (id, { caller = alice, requestId = 'pdf-turn', content = 'Suggest foods for my results.', pdf = report(), locale = 'en' } = {}) => {
    const body = new FormData();
    body.set('content', content);
    body.set('requestId', requestId);
    body.set('locale', locale);
    body.set('file', new Blob([pdf], { type: 'application/pdf' }), 'private-fixture.pdf');
    return request(`/ai/conversations/${id}/messages`, { caller, method: 'POST', body });
  };

  const id = await create();
  assert.equal((await send(id, { caller: bob })).status, 404);
  assert.equal(turns.length, 0);

  const rejected = await send(id, { pdf: syntheticPdf({ text: 'Unsupported report header' }) });
  assert.equal(rejected.status, 422);
  assert.equal(rejected.body.error.code, 'PDF_NO_SUPPORTED_TESTS');
  assert.deepEqual((await request(`/ai/conversations/${id}/messages`)).body.messages, []);

  const response = await send(id);
  assert.equal(response.status, 201);
  const { userMessage, assistantMessage } = response.body;
  assert.equal(userMessage.content, 'Suggest foods for my results.');
  // The assistant's food advice is stored as written. The server never adds a list of test statuses.
  assert.equal(assistantMessage.content, `Synthetic food ideas for Vitamin C.\n\n${labDisclaimers.en}`);
  assert.doesNotMatch(assistantMessage.content, /lab range/);
  assert.deepEqual(turns[0].labResults.map(({ id: test, status }) => ({ test, status })),
    [{ test: 'hemoglobin', status: 'in_range' }, { test: 'vitamin-c', status: 'low' }]);

  // A retry with the same request ID replays the saved turn without reading or replying again.
  const replay = await send(id);
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body.assistantMessage, assistantMessage);
  assert.equal(turns.length, 1);

  const { rows } = await admin.query(
    'SELECT role, content, source_references FROM public.ai_messages WHERE conversation_id = $1 ORDER BY sequence_number',
    [id],
  );
  assert.deepEqual(rows, [
    { role: 'user', content: 'Suggest foods for my results.', source_references: null },
    { role: 'assistant', content: assistantMessage.content, source_references: null },
  ]);

  const deletedId = await create();
  beforeReply = async () => {
    assert.equal((await request(`/ai/conversations/${deletedId}`, { method: 'DELETE' })).status, 200);
  };
  assert.equal((await send(deletedId, { requestId: 'deleted-turn' })).status, 404);
  beforeReply = undefined;

  // A reply or plan instruction that repeats a value from the report is replaced by server-owned
  // food suggestions, without a plan hand-off.
  overrideReply = {
    content: 'Your vitamin C was 0,2 and the lower limit is 0.4.',
    sourceReferences: [], planChangeRequest: 'Use the 13.5 hemoglobin result in the plan.',
  };
  const echoed = await send(id, { requestId: 'echoed-data' });
  assert.equal(echoed.status, 201);
  assert.doesNotMatch(JSON.stringify(echoed.body), /0,2|0\.4|13\.5|lab range/);
  assert.match(echoed.body.assistantMessage.content, /^I read your lab report\. Here are some food ideas/);
  assert.match(echoed.body.assistantMessage.content, /red peppers, kiwi, oranges, strawberries, or broccoli/);
  assert.ok(echoed.body.assistantMessage.content.endsWith(labDisclaimers.en));
  assert.equal(echoed.body.planRevision, undefined);

  overrideReply = {
    content: 'Öğle yemeğine biber ve kivi ekleyebilirsin.',
    sourceReferences: [], planChangeRequest: 'Ara öğünlere kivi ekle.',
  };
  const handoff = await send(id, { requestId: 'food-handoff', locale: 'tr' });
  assert.equal(handoff.status, 201);
  assert.equal(handoff.body.assistantMessage.content, `Öğle yemeğine biber ve kivi ekleyebilirsin.\n\n${labDisclaimers.tr}`);
  assert.match(handoff.body.planRevision.changeRequest, /^Ara öğünlere kivi ekle\./);
  assert.match(handoff.body.planRevision.changeRequest, /kırmızı kapya biber, kivi, portakal, çilek veya brokoli/);

  // The assistant's plan instruction carries over. Catalog foods are added only for a low nutrient.
  const preference = 'Make my plan vegetarian.';
  overrideReply = { content: 'Synthetic vegetarian ideas.', sourceReferences: [], planChangeRequest: preference };
  const previewConversation = await create(bob);
  const previews = [];
  for (const [requestId, vitaminC] of [['low-preference', '0,2'], ['in-range-preference', '0,8']]) {
    const result = await send(previewConversation, { caller: bob, requestId, content: preference, pdf: report(vitaminC) });
    assert.equal(result.status, 201);
    previews.push(result.body.planRevision?.changeRequest);
  }
  assert.ok(previews.every((preview) => preview?.startsWith(preference)), JSON.stringify(previews));
  assert.match(previews[0], /red peppers, kiwi, oranges, strawberries, or broccoli/);
  assert.equal(previews[1], preference);

  overrideReply = { content: 'Synthetic reply.', sourceReferences: [], planChangeRequest: 'x'.repeat(1001) };
  const longTurn = await send(previewConversation, { caller: bob, requestId: 'long-preference', locale: 'tr' });
  assert.equal(longTurn.status, 201);
  assert.equal(longTurn.body.planRevision, undefined);
  assert.ok(longTurn.body.assistantMessage.content.endsWith(labDisclaimers.tr));
  overrideReply = undefined;

  const history = await request(`/ai/conversations/${id}/messages`);
  const storedText = history.body.messages.map(({ content }) => content).join('\n');
  assert.doesNotMatch([storedText, ...logs].join('\n'), /0,2|13\.5|Synthetic instruction canary/i);

  assert.doesNotMatch(JSON.stringify({ logs, rows }), /Synthetic Patient Secret|Synthetic instruction canary|private-fixture|%PDF-|13,5|0,4 - 2,0/);
  assert.doesNotMatch(JSON.stringify(turns), /Synthetic Patient Secret|Synthetic instruction canary|hasta/i);
});

test('G28 stops excess owned PDF uploads before reading or creating a turn', async (t) => {
  let reads = 0;
  let replies = 0;
  const { base, alice, bob } = await accountFixture(t, 'g28-pdf', undefined, {
    readPdf: async (pdf) => { reads += 1; pdf.fill(0); return []; },
    generateReply: async () => { replies += 1; return 'Synthetic reply.'; },
  });
  const post = (path, caller, body) => fetch(base + path, {
    method: 'POST',
    headers: { Authorization: `Bearer ${caller}`, ...(typeof body === 'string' && { 'Content-Type': 'application/json' }) },
    body,
  });
  for (const caller of [alice, bob]) {
    assert.equal((await post('/auth/bootstrap', caller)).status, 200);
  }
  const { conversation } = await (await post('/ai/conversations', alice, '{}')).json();
  const path = `/ai/conversations/${conversation.id}/messages`;
  const send = (caller, requestId) => {
    const body = new FormData();
    body.set('content', 'Synthetic report question');
    body.set('requestId', requestId);
    body.set('file', new Blob(['%PDF- fixture'], { type: 'application/pdf' }), 'fixture.pdf');
    return post(path, caller, body);
  };
  for (let n = 0; n < aiRequestLimits.pdf; n += 1) {
    assert.equal((await send(alice, `fixture-${n}`)).status, 201);
  }
  const rejected = await send(alice, 'excess');
  assert.equal(rejected.status, 429);
  assert.match(rejected.headers.get('Retry-After'), /^[1-9]\d*$/);
  assert.equal((await rejected.json()).error.code, 'AI_RATE_LIMITED');
  assert.equal((await send(bob, 'foreign')).status, 404);
  assert.equal(reads, aiRequestLimits.pdf);
  assert.equal(replies, aiRequestLimits.pdf);
  const history = await fetch(base + path, { headers: { Authorization: `Bearer ${alice}` } });
  const { messages } = await history.json();
  assert.equal(messages.length, aiRequestLimits.pdf * 2);
  assert.ok(messages.every(({ requestId }) => requestId !== 'excess'));
});

test('G27 server food options fit only the caller\'s own stored diet and allergies', async (t) => {
  let reply;
  const { base, alice, bob } = await accountFixture(t, 'g27-diet', undefined, {
    readPdf: (pdf, locale) => readLabResults(pdf, locale),
    generateReply: async () => reply,
  });
  async function request(path, { caller, method = 'GET', body } = {}) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (typeof body === 'string') headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body, signal: AbortSignal.timeout(5000) });
    return { status: response.status, body: await response.json() };
  }
  // Synthetic report: vitamin D and vitamin E below the invented lab ranges.
  const pdf = syntheticPdf({ pageItems: [tableItems([
    ['Test Adı', 'Sonuç', 'Birim', 'Referans'],
    ['D Vitamini', '9', 'ng/mL', '30 - 100'],
    ['E vitamini', '2', 'mg/L', '5 - 20'],
  ])] });
  async function send(caller, requestId, content = 'Add a snack to my plan.') {
    const conversation = await request('/ai/conversations', { caller, method: 'POST', body: '{}' });
    assert.equal(conversation.status, 201);
    const body = new FormData();
    body.set('content', content);
    body.set('requestId', requestId);
    body.set('locale', 'en');
    body.set('file', new Blob([pdf], { type: 'application/pdf' }), 'private-fixture.pdf');
    const result = await request(`/ai/conversations/${conversation.body.conversation.id}/messages`, { caller, method: 'POST', body });
    assert.equal(result.status, 201);
    return result.body;
  }
  for (const caller of [alice, bob]) {
    assert.equal((await request('/auth/bootstrap', { caller, method: 'POST' })).status, 200);
  }
  const saved = await request('/profile', {
    caller: bob, method: 'PUT',
    body: JSON.stringify({ birthDate: '2000-02-29', heightCm: 172, activityLevel: 'moderately_active',
      dietaryPreferences: { preferences: ['vegan'], allergies: ['Fındık'] } }),
  });
  assert.equal(saved.status, 200);

  reply = { content: 'Synthetic snack ideas.', sourceReferences: [], planChangeRequest: 'Add a daily snack.' };
  assert.equal((await send(bob, 'vegan-diet')).planRevision.changeRequest, 'Add a daily snack.\n\nIf compatible with ' +
    'the request, dietary restrictions, and allergies, consider these foods: sunflower seeds, spinach, or avocado.');
  // Bob's diet never shapes another account's options.
  assert.match((await send(alice, 'no-diet')).planRevision.changeRequest,
    /: salmon, sardines, mackerel, anchovies, or egg yolks; sunflower seeds, hazelnuts, almonds, spinach, or avocado\.$/);

  // A reply that repeats a range bound is replaced by server-owned suggestions for the same diet.
  reply = { content: 'The lower limit is 30.', sourceReferences: [], planChangeRequest: '' };
  const fallback = (await send(bob, 'vegan-fallback', 'What should I eat?')).assistantMessage.content;
  assert.match(fallback, /: sunflower seeds, spinach, or avocado\.\n\nFor balanced eating, build each meal around vegetables, a protein source such as lentils/);
  assert.doesNotMatch(fallback, /salmon|egg|fish|hazelnut|30/);
  assert.ok(fallback.endsWith(labDisclaimers.en));
});

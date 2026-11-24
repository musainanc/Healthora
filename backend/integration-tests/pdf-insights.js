import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readLabResults } from '../src/services/pdf-insights.service.js';
import { syntheticPdf, tableItems } from '../test/helpers/pdf-fixture.js';
import { accountFixture } from './account-fixture.js';

// Synthetic report: invented person, identifier and values.
const report = () => syntheticPdf({ pageItems: [tableItems([
  ['Hasta Adı', 'Synthetic Patient Secret'],
  ['No', 'Test Adı', 'Sonuç', 'Birim', 'Referans'],
  ['1', 'HEMOGLOBİN (HGB)', '13,5', 'g/dL', '12,0 - 17,5'],
  ['2', 'C Vitamini', '0,2', 'mg/dL', '0,4 - 2,0'],
])] });

test('G27 a PDF attached to an owned chat message reaches only that reply and is never stored', async (t) => {
  const logs = [];
  t.mock.method(console, 'info', (message) => logs.push(message));
  const turns = [];
  let beforeReply;
  const { base, alice, bob, admin } = await accountFixture(t, 'g27', undefined, {
    readPdf: (pdf, locale) => readLabResults(pdf, locale),
    async generateReply(turn) {
      turns.push(turn);
      await beforeReply?.();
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
  const create = async () => {
    const result = await request('/ai/conversations', { method: 'POST', body: '{}', json: true });
    assert.equal(result.status, 201);
    return result.body.conversation.id;
  };
  const send = (id, { caller = alice, requestId = 'pdf-turn', content = 'Suggest foods for my results.', pdf = report() } = {}) => {
    const body = new FormData();
    body.set('content', content);
    body.set('requestId', requestId);
    body.set('locale', 'en');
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
  assert.equal(assistantMessage.content, 'Synthetic food ideas for Vitamin C.');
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
    { role: 'assistant', content: 'Synthetic food ideas for Vitamin C.', source_references: null },
  ]);

  const deletedId = await create();
  beforeReply = async () => {
    assert.equal((await request(`/ai/conversations/${deletedId}`, { method: 'DELETE' })).status, 200);
  };
  assert.equal((await send(deletedId, { requestId: 'deleted-turn' })).status, 404);
  beforeReply = undefined;

  assert.doesNotMatch(JSON.stringify({ logs, rows }), /Synthetic Patient Secret|private-fixture|%PDF-|13,5|0,4 - 2,0/);
  assert.doesNotMatch(JSON.stringify(turns), /Synthetic Patient Secret|hasta/i);
});

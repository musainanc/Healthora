import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { syntheticPdf } from './helpers/pdf-fixture.js';

test('an owned conversation saves only the educational explanation of a synthetic PDF', async (t) => {
  let providerInput;
  const inserted = [];
  const client = {
    async query(sql, values) {
      if (sql.includes('FOR UPDATE')) return { rowCount: 1 };
      if (sql.includes('INSERT INTO public.ai_messages')) {
        inserted.push(values);
        return { rows: [{ role: 'assistant', content: values[1] }] };
      }
      return {};
    },
    release() {},
  };
  const app = createApp({
    allowedOrigins: [],
    verifyIdToken: async () => ({ uid: 'synthetic-user' }),
    pool: {
      query: async () => ({ rows: [{ id: '1' }], rowCount: 1 }),
      connect: async () => client,
    },
    explainPdf: async ({ excerpt }) => {
      providerInput = excerpt;
      return 'This result can be discussed with a healthcare professional.';
    },
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const form = new FormData();
  form.set('file', new Blob([syntheticPdf()], { type: 'application/pdf' }), 'synthetic.pdf');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/conversations/1/pdf-insights`, {
    method: 'POST',
    headers: { Authorization: 'Bearer synthetic-token' },
    body: form,
  });
  assert.equal(response.status, 201);
  const { assistantMessage } = await response.json();
  assert.equal(providerInput, 'Hemoglobin: 13.5 g/dL');
  assert.match(assistantMessage.content, /does not replace professional medical advice/i);
  assert.deepEqual(inserted, [['1', assistantMessage.content]]);
});

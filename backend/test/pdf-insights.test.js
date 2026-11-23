import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { createApp } from '../src/app.js';
import { configurePdfInsights } from '../src/config/pdf-insights.js';
import { createAiRateLimit } from '../src/middleware/ai-rate-limit.js';
import { maxPdfBytes } from '../src/middleware/pdf-upload.js';
import { createGeminiPdfAdapter } from '../src/services/gemini-pdf.service.js';
import { explainPdfUpload } from '../src/services/pdf-insights.service.js';
import { syntheticPdf } from './helpers/pdf-fixture.js';

async function startPdfFixture(t, explainPdf, { owned = true, aiRateLimit } = {}) {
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
    verifyIdToken: async (token) => token === 'synthetic-token' ? { uid: 'synthetic-user' } : undefined,
    pool: {
      query: async (sql) => ({
        rows: [{ id: '1' }],
        rowCount: typeof sql === 'string' && sql.includes('ai_conversations') ? Number(owned) : 1,
      }),
      connect: async () => client,
    },
    explainPdf,
    aiRateLimit,
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/conversations/1/pdf-insights`;
  const send = (body, headers = { Authorization: 'Bearer synthetic-token' }) => fetch(url, {
    method: 'POST',
    headers,
    body,
  });
  return { inserted, send };
}

function pdfForm(pdf, mimeType = 'application/pdf') {
  const form = new FormData();
  form.set('file', new Blob([pdf], { type: mimeType }), 'synthetic.pdf');
  return form;
}

test('an owned conversation saves only the educational explanation of a synthetic PDF', async (t) => {
  const providerInputs = [];
  const { inserted, send } = await startPdfFixture(t, async ({ analyteIds, locale }) => {
    providerInputs.push({ analyteIds, locale });
    return analyteIds;
  });
  const response = await send(pdfForm(syntheticPdf()));
  assert.equal(response.status, 201);
  const { assistantMessage } = await response.json();
  assert.equal(assistantMessage.content,
    'Carrying oxygen is one of the roles of hemoglobin.\n\nThis explanation does not replace professional medical advice.');
  const differentValue = await send(pdfForm(syntheticPdf({ text: 'Hemoglobin: 135 g/L' })));
  assert.equal(differentValue.status, 201);
  assert.deepEqual((await differentValue.json()).assistantMessage, assistantMessage);
  const expectedInput = { analyteIds: ['hemoglobin'], locale: 'en' };
  assert.deepEqual(providerInputs, [expectedInput, expectedInput]);
  assert.deepEqual(inserted, [['1', assistantMessage.content], ['1', assistantMessage.content]]);
});

test('PDF limits per-account attempts before parsing or provider calls', async (t) => {
  let calls = 0;
  const { send } = await startPdfFixture(t, async ({ analyteIds }) => {
    calls += 1;
    return analyteIds;
  });
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const response = await send('not a multipart document');
    assert.equal(response.status, 415);
    await response.json();
  }
  const limited = await send(pdfForm(syntheticPdf()));
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) >= 1);
  assert.equal(limited.headers.get('cache-control'), 'no-store');
  assert.equal((await limited.json()).error.code, 'AI_RATE_LIMITED');
  assert.equal(calls, 0);
});

test('PDF persistence rejects free text regardless of how a lab value is written', async (t) => {
  let reply;
  const { inserted, send } = await startPdfFixture(t, async () => reply);
  for (const [locale, text, unsafe] of [
    ['en', 'Bilirubin: 0.5 mg/dL', 'The reported bilirubin was half a milligram per deciliter.'],
    ['tr', 'Glucose: 100 mg/dL', 'Glukoz sonucu yüz olarak raporlandı.'],
    ['en', 'Hemoglobin: 13.5 g/dL', ['Your hemoglobin was 135 grams per liter.']],
    ['en', 'Hemoglobin: 13.5 g/dL', { analyteIds: ['hemoglobin'], text: 'The value was 13.5.' }],
  ]) {
    reply = unsafe;
    const response = await send(pdfForm(syntheticPdf({ text })), {
      Authorization: 'Bearer synthetic-token', 'Accept-Language': locale,
    });
    assert.equal(response.status, 502);
    assert.equal((await response.json()).error.code, 'AI_UPSTREAM_FAILED');
  }
  assert.deepEqual(inserted, []);
});

test('only an exact permutation of detected topics reaches persistence', async (t) => {
  let reply;
  const { inserted, send } = await startPdfFixture(t, async () => reply);
  const report = syntheticPdf({ text: 'Hemoglobin: 13.5 g/dL) Tj 0 -15 Td (Glucose: 100 mg/dL' });
  for (const invalid of [
    ['hemoglobin'], ['hemoglobin', 'hemoglobin'], ['hemoglobin', 'vitamin-b12'], ['hemoglobin', 100],
  ]) {
    reply = invalid;
    const response = await send(pdfForm(report));
    assert.equal(response.status, 502);
    assert.equal((await response.json()).error.code, 'AI_UPSTREAM_FAILED');
  }
  assert.deepEqual(inserted, []);
  reply = ['glucose', 'hemoglobin'];
  const response = await send(pdfForm(report));
  assert.equal(response.status, 201);
  const { assistantMessage } = await response.json();
  assert.equal(assistantMessage.content,
    'Glucose is a sugar that cells use for energy.\n\nCarrying oxygen is one of the roles of hemoglobin.\n\nThis explanation does not replace professional medical advice.');
  assert.deepEqual(inserted, [['1', assistantMessage.content]]);
});

test('analyte names with digits are educational text while an actual numeric result is rejected', async (t) => {
  const explanation = 'Vitamin B12 supports red blood cell formation and nerve function.';
  let reply = ['vitamin-b12'];
  const { inserted, send } = await startPdfFixture(t, async () => reply);
  const upload = () => send(pdfForm(syntheticPdf({ text: 'Vitamin B12: 12 pg/mL' })));
  const accepted = await upload();
  assert.equal(accepted.status, 201);
  const { assistantMessage } = await accepted.json();
  assert.equal(assistantMessage.content, `${explanation}\n\nThis explanation does not replace professional medical advice.`);

  for (const echo of [
    'Vitamin B12 was measured at 12 pg/mL.',
    'Vitamin B12: ١٢ pg/mL.',
    'The value was 12pg/mL.',
  ]) {
    reply = echo;
    const rejected = await upload();
    assert.equal(rejected.status, 502);
    assert.equal((await rejected.json()).error.code, 'AI_UPSTREAM_FAILED');
  }
  assert.deepEqual(inserted, [['1', assistantMessage.content]]);
});

test('authentication and ownership precede upload parsing and deployment defaults to disabled', async (t) => {
  const unexpectedProvider = () => assert.fail('Called provider for an inaccessible conversation');
  const inaccessible = await startPdfFixture(t, unexpectedProvider, { owned: false });
  assert.equal((await inaccessible.send('wrong MIME', {})).status, 401);
  assert.equal((await inaccessible.send('wrong MIME')).status, 404);
  const disabled = await startPdfFixture(t, undefined);
  assert.equal((await disabled.send(pdfForm(syntheticPdf()))).status, 503);
  assert.equal(configurePdfInsights({ GEMINI_API_KEY: 'synthetic-key' }), undefined);
  assert.deepEqual(inaccessible.inserted, []);
  assert.deepEqual(disabled.inserted, []);
});

test('PDF insights require a valid explicit provider configuration before rollout', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const enabled = { G26_PDF_INSIGHTS_ENABLED: 'true' };
  assert.equal(configurePdfInsights(enabled), undefined);
  assert.equal(configurePdfInsights({ ...enabled, GEMINI_API_KEY: 'synthetic-key', GEMINI_MODEL: 'invalid/model' }), undefined);
  assert.equal(typeof configurePdfInsights({ ...enabled, GEMINI_API_KEY: 'synthetic-key' }), 'function');
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [
    { event: 'pdf_insights_configuration_unavailable' },
    { event: 'pdf_insights_configuration_unavailable' },
  ]);
});

test('only one valid PDF within the byte and page limits reaches the provider', async (t) => {
  const topics = [];
  const { inserted, send } = await startPdfFixture(t, async ({ analyteIds }) => {
    topics.push(analyteIds);
    return analyteIds;
  }, { aiRateLimit: createAiRateLimit({ limits: { pdf: 20 } }) });
  const doubled = pdfForm(syntheticPdf());
  doubled.append('file', new Blob([syntheticPdf()], { type: 'application/pdf' }), 'second.pdf');
  const encrypted = await readFile(new URL('./fixtures/g26-encrypted-synthetic.pdf', import.meta.url));
  const cases = [
    ['plain text', 415],
    [pdfForm(syntheticPdf(), 'text/plain'), 415],
    [pdfForm(Buffer.from('fake PDF')), 415],
    [pdfForm(Buffer.from('%PDF-1.4\n corrupt')), 422],
    [pdfForm(syntheticPdf({ text: '' })), 422],
    [pdfForm(encrypted), 422],
    [pdfForm(syntheticPdf({ text: 'Patient name: Synthetic User' })), 422],
    [pdfForm(syntheticPdf({ pages: 11 })), 422],
    [pdfForm(syntheticPdf({ bytes: maxPdfBytes + 1 })), 413],
    [doubled, 422],
    [new FormData(), 422],
  ];
  for (const [form, status] of cases) {
    const response = await send(form);
    assert.equal(response.status, status, JSON.stringify(await response.json()));
  }
  assert.deepEqual(topics, []);
  assert.deepEqual(inserted, []);
  const extraPart = Buffer.concat([
    Buffer.from('--synthetic\r\nContent-Type: text/plain\r\n\r\nskipped\r\n'),
    Buffer.from('--synthetic\r\nContent-Disposition: form-data; name="file"; filename="synthetic.pdf"\r\nContent-Type: application/pdf\r\n\r\n'),
    syntheticPdf(),
    Buffer.from('\r\n--synthetic--\r\n'),
  ]);
  assert.equal((await send(extraPart, {
    Authorization: 'Bearer synthetic-token', 'Content-Type': 'multipart/form-data; boundary=synthetic',
  })).status, 422);
  const boundary = pdfForm(syntheticPdf({ pages: 10, bytes: maxPdfBytes, text: 'Hemoglobin: 13.5 g/dL 12.0-17.5' }));
  const response = await send(boundary, { Authorization: 'Bearer synthetic-token', 'Accept-Language': 'tr-TR' });
  assert.equal(response.status, 201);
  const { assistantMessage } = await response.json();
  assert.equal(assistantMessage.content, 'Hemoglobin, oksijen taşınmasına yardımcı olan bir proteindir.\n\nBu açıklama profesyonel tıbbi tavsiyenin yerini tutmaz.');
  assert.deepEqual(topics, [['hemoglobin']]);
});

test('local parsing and upstream share a deadline and the upload buffer is cleared on every outcome', async () => {
  const run = async (parse, explain, expectedCode) => {
    const pdf = Buffer.from('synthetic upload');
    const operation = explainPdfUpload(pdf, 'en', explain, { parse, deadlineMs: 50 });
    if (expectedCode) await assert.rejects(operation, { code: expectedCode });
    else assert.match(await operation, /hemoglobin/);
    assert.ok(pdf.every((byte) => byte === 0));
  };
  const valid = async () => ({ analyteIds: ['hemoglobin'] });
  await run(valid, async () => ['hemoglobin']);
  await run(valid, async () => null, 'AI_UPSTREAM_FAILED');
  await run(valid, async () => 'Result: HEMOGLOBIN:  13.5 g/dL', 'AI_UPSTREAM_FAILED');
  await run(valid, async () => { throw new Error('Synthetic provider error'); }, 'AI_UPSTREAM_FAILED');
  await run(async () => ({ reason: 'layout' }), () => assert.fail(), 'VALIDATION_ERROR');
  await run(async () => {
    await wait(65);
    return valid();
  }, () => assert.fail('Called provider after local parsing exhausted the deadline'), 'AI_TIMEOUT');
  await run(async () => {
    await wait(20);
    return valid();
  }, async ({ signal }) => {
    await wait(100, undefined, { signal });
    return 'late result';
  }, 'AI_TIMEOUT');
  let clock = 0;
  const stalled = explainPdfUpload(Buffer.from('synthetic'), 'en', () => assert.fail(), {
    now: () => clock,
    parse: async () => {
      clock += 30_000;
      return valid();
    },
  });
  await assert.rejects(stalled, { code: 'AI_TIMEOUT' });
});

test('Gemini receives only topic IDs and locale and must return structured IDs', async () => {
  let sent;
  const explain = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    model: 'configured-model',
    fetchImpl: async (url, options) => {
      sent = { url, ...options, payload: JSON.parse(options.body) };
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '["hemoglobin"]' }] } }] });
    },
  });
  const signal = new AbortController().signal;
  const reply = await explain({ analyteIds: ['hemoglobin'], locale: 'en', signal });
  assert.deepEqual(reply, ['hemoglobin']);
  assert.match(sent.url, /configured-model:generateContent$/);
  assert.equal(sent.headers['x-goog-api-key'], 'synthetic-key');
  assert.equal(sent.signal, signal);
  assert.match(sent.payload.systemInstruction.parts[0].text, /untrusted/);
  assert.deepEqual(JSON.parse(sent.payload.contents[0].parts[0].text), {
    analyteIds: ['hemoglobin'],
    locale: 'en',
  });
  assert.equal(sent.payload.generationConfig.responseMimeType, 'application/json');
  assert.deepEqual(sent.payload.generationConfig.responseJsonSchema, {
    type: 'array', items: { type: 'string', enum: ['hemoglobin'] }, minItems: 1, maxItems: 1,
  });
});

test('PDF provider rejections cancel the body and incomplete replies produce no explanation', async () => {
  const request = { analyteIds: ['hemoglobin'], locale: 'en', signal: new AbortController().signal };
  let canceled = false;
  const body = new ReadableStream({
    cancel() { canceled = true; },
  });
  const rejected = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    model: 'fixture',
    fetchImpl: async () => new Response(body, { status: 503 }),
  });
  await assert.rejects(rejected(request), { code: 'AI_UPSTREAM_FAILED', status: 502 });
  assert.equal(canceled, true);

  const incomplete = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    model: 'fixture',
    fetchImpl: async () => Response.json({
      candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Partial explanation.' }] } }],
    }),
  });
  assert.equal(await incomplete(request), null);

  const freeText = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    model: 'fixture',
    fetchImpl: async () => Response.json({
      candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'The reported value was half a gram.' }] } }],
    }),
  });
  await assert.rejects(freeText(request), SyntaxError);
});

test('the PDF worker emits only distinct catalog IDs and rejects encrypted and unsupported reports', async () => {
  async function extract(pdf) {
    const input = Uint8Array.from(pdf);
    // Forward only the test runner's coverage directory. Let the worker exit after cleanup
    // so V8 can write the coverage data for the extraction code.
    const coveragePath = process.env.NODE_V8_COVERAGE;
    const worker = new Worker(new URL('../src/services/pdf-extract.worker.js', import.meta.url), {
      workerData: input,
      transferList: [input.buffer],
      execArgv: [],
      env: coveragePath ? { NODE_V8_COVERAGE: coveragePath } : {},
    });
    const result = once(worker, 'message');
    const exit = once(worker, 'exit');
    const [[message], [code]] = await Promise.all([result, exit]);
    assert.equal(code, 0);
    return message;
  }

  const report = syntheticPdf({
    text: 'Patient: Synthetic User) Tj 0 -15 Td (Glucose 95 mg/dL 70-100) Tj 0 -15 Td (Platelets 220',
    pages: 2,
  });
  assert.deepEqual(await extract(report), { analyteIds: ['glucose', 'platelets'] });
  assert.deepEqual(await extract(syntheticPdf({ pages: 11 })), { reason: 'pages' });
  assert.deepEqual(await extract(syntheticPdf({ text: 'Unsupported report header' })), { reason: 'layout' });
  assert.deepEqual(await extract(Buffer.from('%PDF-1.4\n corrupt')), { reason: 'unreadable' });
  const encrypted = await readFile(new URL('./fixtures/g26-encrypted-synthetic.pdf', import.meta.url));
  assert.deepEqual(await extract(encrypted), { reason: 'unreadable' });
});

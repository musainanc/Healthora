import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { Worker } from 'node:worker_threads';
import { createApp } from '../src/app.js';
import { configurePdfInsights } from '../src/config/pdf-insights.js';
import { maxPdfBytes } from '../src/middleware/pdf-upload.js';
import { AiRateLimitError, resetModelCooldowns } from '../src/services/gemini-chat.service.js';
import { createGeminiPdfAdapter, createGeminiPdfRowMatcher } from '../src/services/gemini-pdf.service.js';
import { explainPdfUpload } from '../src/services/pdf-insights.service.js';
import { syntheticPdf, tableItems } from './helpers/pdf-fixture.js';

async function startPdfFixture(t, explainPdf, { owned = true, path = '/ai/conversations/1/pdf-insights' } = {}) {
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
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1${path}`;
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

test('authentication and ownership precede upload parsing and a disabled server answers 503', async (t) => {
  const unexpectedProvider = () => assert.fail('Called provider for an inaccessible conversation');
  const inaccessible = await startPdfFixture(t, unexpectedProvider, { owned: false });
  assert.equal((await inaccessible.send('wrong MIME', {})).status, 401);
  assert.equal((await inaccessible.send('wrong MIME')).status, 404);
  const disabled = await startPdfFixture(t, undefined);
  const unavailable = await disabled.send(pdfForm(syntheticPdf()));
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).error.code, 'PDF_INSIGHTS_UNAVAILABLE');
  assert.deepEqual(inaccessible.inserted, []);
  assert.deepEqual(disabled.inserted, []);
});

test('the G26 path remains an alias of the canonical chat path', async (t) => {
  const legacy = await startPdfFixture(t, async ({ analyteIds }) => analyteIds, { path: '/conversations/1/pdf-insights' });
  const response = await legacy.send(pdfForm(syntheticPdf()));
  assert.equal(response.status, 201);
  assert.equal(legacy.inserted.length, 1);
});

test('PDF insights are enabled by a usable Gemini key and the flag is only a kill switch', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const info = t.mock.method(console, 'info', () => {});
  const key = { GEMINI_API_KEY: 'synthetic-key' };
  const enabled = configurePdfInsights(key);
  assert.equal(typeof enabled, 'function');
  assert.equal(enabled.matchRows, undefined);
  assert.equal(typeof configurePdfInsights({ ...key, G26_PDF_INSIGHTS_ENABLED: 'true' }), 'function');
  assert.equal(configurePdfInsights({ ...key, G26_PDF_INSIGHTS_ENABLED: 'FALSE' }), undefined);
  assert.equal(configurePdfInsights({}), undefined);
  assert.equal(configurePdfInsights({ ...key, GEMINI_MODEL: 'invalid/model' }), undefined);
  assert.equal(typeof configurePdfInsights({ ...key, PDF_AI_ROW_MATCHING_ENABLED: 'true' }).matchRows, 'function');
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [
    { event: 'pdf_insights_disabled', reason: 'disabled_by_flag' },
    { event: 'pdf_insights_disabled', reason: 'missing_api_key' },
    { event: 'pdf_insights_disabled', reason: 'invalid_model' },
  ]);
  assert.deepEqual(info.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)),
    [{ event: 'pdf_ai_row_matching_enabled' }]);
});

test('only one valid PDF within the byte and page limits reaches the provider', async (t) => {
  const topics = [];
  const { inserted, send } = await startPdfFixture(t, async ({ analyteIds }) => {
    topics.push(analyteIds);
    return analyteIds;
  });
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
  await run(async () => ({ reason: 'layout' }), () => assert.fail(), 'PDF_NO_SUPPORTED_TESTS');
  await run(async () => ({ reason: 'encrypted' }), () => assert.fail(), 'PDF_ENCRYPTED');
  await run(async () => ({ reason: 'pages' }), () => assert.fail(), 'PDF_PAGE_LIMIT');
  await run(async () => ({ reason: 'unreadable' }), () => assert.fail(), 'PDF_UNREADABLE');
  await run(valid, async () => { throw new AiRateLimitError(); }, 'AI_RATE_LIMITED');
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

function geminiReply(value, finishReason = 'STOP') {
  return Response.json({ candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(value) }] } }] });
}

test('Gemini receives only topic IDs and locale through the shared generator', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  let sent;
  const explain = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    models: ['gemini-3.5-flash-lite'],
    fetchImpl: async (url, options) => {
      sent = { url, ...options, payload: JSON.parse(options.body) };
      return geminiReply(['hemoglobin']);
    },
  });
  const reply = await explain({ analyteIds: ['hemoglobin'], locale: 'en', signal: new AbortController().signal });
  assert.deepEqual(reply, ['hemoglobin']);
  assert.match(sent.url, /gemini-3\.5-flash-lite:generateContent$/);
  assert.equal(sent.headers['x-goog-api-key'], 'synthetic-key');
  assert.match(sent.payload.systemInstruction.parts[0].text, /untrusted/);
  assert.deepEqual(JSON.parse(sent.payload.contents[0].parts[0].text), { analyteIds: ['hemoglobin'], locale: 'en' });
  assert.deepEqual(sent.payload.generationConfig, {
    responseMimeType: 'application/json',
    responseJsonSchema: { type: 'array', items: { type: 'string', enum: ['hemoglobin'] }, minItems: 1, maxItems: 1 },
    maxOutputTokens: 2048,
    thinkingConfig: { thinkingLevel: 'minimal' },
  });
});

test('the PDF adapter falls back to another model when one fails or returns an invalid order', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  t.mock.method(console, 'warn', () => {});
  const calls = [];
  const explain = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    models: ['primary-model', 'second-model', 'third-model'],
    retryDelayMs: 0,
    fetchImpl: async (url) => {
      const model = /models\/([^:]+)/.exec(url)[1];
      calls.push(model);
      if (model === 'primary-model') return new Response('{}', { status: 503 });
      if (model === 'second-model') return geminiReply(['hemoglobin', 'hemoglobin']);
      return geminiReply(['glucose', 'hemoglobin']);
    },
  });
  const order = await explain({ analyteIds: ['hemoglobin', 'glucose'], locale: 'tr', signal: new AbortController().signal });
  assert.deepEqual(order, ['glucose', 'hemoglobin']);
  assert.ok(calls.includes('primary-model') && calls.includes('second-model'));
  assert.equal(calls.at(-1), 'third-model');
});

test('the PDF adapter reports AI_RATE_LIMITED when every model is rate limited and skips cooling models', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  t.mock.method(console, 'warn', () => {});
  let calls = 0;
  const explain = createGeminiPdfAdapter({
    apiKey: 'synthetic-key',
    models: ['primary-model', 'second-model'],
    retryDelayMs: 0,
    fetchImpl: async () => {
      calls += 1;
      return Response.json({ error: { details: [{ retryDelay: '30s' }] } }, { status: 429 });
    },
  });
  const request = { analyteIds: ['hemoglobin'], locale: 'en', signal: new AbortController().signal };
  await assert.rejects(explain(request), { status: 429, code: 'AI_RATE_LIMITED' });
  assert.equal(calls, 2);
  await assert.rejects(explain(request), { status: 429, code: 'AI_RATE_LIMITED' });
  assert.equal(calls, 2);

  // End to end, the route forwards the usage limit instead of a generic upstream failure.
  const { inserted, send } = await startPdfFixture(t, explain);
  const response = await send(pdfForm(syntheticPdf()));
  assert.equal(response.status, 429);
  assert.equal((await response.json()).error.code, 'AI_RATE_LIMITED');
  assert.deepEqual(inserted, []);
});

test('PDF provider rejections cancel the body and incomplete or free-text replies fail as upstream errors', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  t.mock.method(console, 'warn', () => {});
  const request = { analyteIds: ['hemoglobin'], locale: 'en', signal: new AbortController().signal };
  let canceled = 0;
  const rejected = createGeminiPdfAdapter({
    apiKey: 'synthetic-key', models: ['fixture'], retryDelayMs: 0,
    fetchImpl: async () => new Response(new ReadableStream({ cancel() { canceled += 1; } }), { status: 400 }),
  });
  await assert.rejects(rejected(request), { code: 'AI_UPSTREAM_FAILED', status: 502 });
  assert.equal(canceled, 1);
  for (const reply of [
    () => geminiReply(['hemoglobin'], 'MAX_TOKENS'),
    () => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'The value was half.' }] } }] }),
    () => geminiReply(['vitamin-b12']),
  ]) {
    const adapter = createGeminiPdfAdapter({ apiKey: 'synthetic-key', models: ['fixture'], retryDelayMs: 0, fetchImpl: async () => reply() });
    await assert.rejects(adapter(request), { code: 'AI_UPSTREAM_FAILED', status: 502 });
  }
});

test('the PDF request keeps a 30-second total deadline across parsing and the provider', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let providerSignal;
  const explain = createGeminiPdfAdapter({
    apiKey: 'synthetic-key', models: ['fixture'],
    fetchImpl: (_url, { signal }) => {
      providerSignal = signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    },
  });
  const pdf = Buffer.from('synthetic upload');
  let settled = false;
  const operation = explainPdfUpload(pdf, 'en', explain, { parse: async () => ({ analyteIds: ['hemoglobin'] }) });
  operation.catch(() => {}).finally(() => { settled = true; });
  await wait(0);
  for (let step = 0; step < 5; step += 1) await Promise.resolve();
  assert.ok(providerSignal, 'provider was called');
  t.mock.timers.tick(29_999);
  for (let step = 0; step < 5; step += 1) await Promise.resolve();
  assert.equal(settled, false);
  t.mock.timers.tick(1);
  await assert.rejects(operation, { status: 504, code: 'AI_TIMEOUT' });
  assert.equal(providerSignal.aborted, true);
  assert.ok(pdf.every((byte) => byte === 0));
});

test('optional AI row matching sends only masked rows and accepts only catalog IDs', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  const sent = [];
  const matchRows = createGeminiPdfRowMatcher({
    apiKey: 'synthetic-key', models: ['fixture'], retryDelayMs: 0,
    fetchImpl: async (_url, { body }) => {
      sent.push(JSON.parse(JSON.parse(body).contents[0].parts[0].text));
      return geminiReply(sent.length === 1 ? ['ferritin', 'unknown-id'] : ['ferritin']);
    },
  });
  const rows = ['# synthetic marker #,## u/l'];
  assert.deepEqual(await matchRows({ rows, signal: new AbortController().signal }), ['ferritin']);
  assert.deepEqual(sent, [{ rows }, { rows }]);

  const providerInputs = [];
  const explain = async (input) => {
    providerInputs.push(input);
    return input.analyteIds;
  };
  const content = await explainPdfUpload(Buffer.from('synthetic'), 'en', explain, {
    parse: async (_pdf, _signal, { collectRows }) => {
      assert.equal(collectRows, true);
      return { reason: 'layout', maskedRows: rows };
    },
    matchRows: async (input) => {
      assert.deepEqual(input.rows, rows);
      return ['ferritin', 'invented'];
    },
  });
  assert.match(content, /ferritin/i);
  assert.deepEqual(providerInputs.map(({ analyteIds }) => analyteIds), [['ferritin']]);

  // A failed row match keeps the locally recognised IDs.
  const warn = t.mock.method(console, 'warn', () => {});
  const fallback = await explainPdfUpload(Buffer.from('synthetic'), 'en', explain, {
    parse: async () => ({ analyteIds: ['hemoglobin'], maskedRows: rows }),
    matchRows: async () => { throw new Error('Synthetic row failure'); },
  });
  assert.match(fallback, /hemoglobin/);
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [{ event: 'pdf_row_matching_failed' }]);
});

test('the PDF worker emits only distinct catalog IDs and rejects encrypted and unsupported reports', async () => {
  async function extract(pdf, collectRows = false) {
    const input = Uint8Array.from(pdf);
    // Forward only the test runner's coverage directory. Let the worker exit after cleanup
    // so V8 can write the coverage data for the extraction code.
    const coveragePath = process.env.NODE_V8_COVERAGE;
    const worker = new Worker(new URL('../src/services/pdf-extract.worker.js', import.meta.url), {
      workerData: { pdf: input, collectRows },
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
  assert.deepEqual(await extract(encrypted), { reason: 'encrypted' });
  const table = syntheticPdf({ pageItems: [tableItems([
    ['No', 'Test Adı', 'Sonuç', 'Birim'],
    ['1', 'HEMOGLOBİN (HGB)', '13,5', 'g/dL'],
    ['2', 'Hasta Adı', 'Synthetic Person 42'],
    ['3', 'Synthetic Marker', '7,25', 'U/L'],
  ])] });
  assert.deepEqual(await extract(table), { analyteIds: ['hemoglobin'] });
  assert.deepEqual(await extract(table, true), { analyteIds: ['hemoglobin'], maskedRows: ['# synthetic marker #,## u/l'] });
});

test('the PDF worker never loads the native canvas addon', async () => {
  // Loading @napi-rs/canvas in every short-lived worker crashed the API process under load.
  const input = Uint8Array.from(syntheticPdf());
  const worker = new Worker(new URL('../src/services/pdf-extract.worker.js', import.meta.url), {
    workerData: { pdf: input },
    transferList: [input.buffer],
    execArgv: [],
    env: {},
    stdout: true,
    stderr: true,
  });
  let output = '';
  worker.stdout.on('data', (chunk) => { output += chunk; });
  worker.stderr.on('data', (chunk) => { output += chunk; });
  const [[message], [code]] = await Promise.all([once(worker, 'message'), once(worker, 'exit')]);
  assert.equal(code, 0);
  assert.deepEqual(message, { analyteIds: ['hemoglobin'] });
  assert.match(output, /Cannot load "@napi-rs\/canvas" package: "Error: Native canvas is not used for text extraction\."/);
});

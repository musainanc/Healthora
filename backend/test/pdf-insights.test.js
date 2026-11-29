import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { test } from 'node:test';
import { aiRequestLimits } from '../src/middleware/ai-rate-limit.js';
import { Worker } from 'node:worker_threads';
import { createApp } from '../src/app.js';
import { configurePdfInsights } from '../src/config/pdf-insights.js';
import { maxPdfBytes } from '../src/middleware/pdf-upload.js';
import { createChatReply, withLabDisclaimer } from '../src/services/chat-reply.service.js';
import {
  AiRateLimitError, createGeminiChatAdapter, labDisclaimers, resetModelCooldowns,
} from '../src/services/gemini-chat.service.js';
import { createGeminiPdfRowMatcher } from '../src/services/gemini-pdf.service.js';
import { readLabResults } from '../src/services/pdf-insights.service.js';
import { syntheticPdf, tableItems } from './helpers/pdf-fixture.js';

// Every report here is synthetic. Names, identifiers and values are invented.
const tablePdf = () => syntheticPdf({ pageItems: [tableItems([
  ['Hasta Adı', 'Synthetic Person'],
  ['TC Kimlik No', '10000000146'],
  ['No', 'Test Adı', 'Sonuç', 'Birim', 'Referans'],
  ['1', 'HEMOGLOBİN (HGB)', '13,5', 'g/dL', '12,0 - 17,5'],
  ['2', 'C Vitamini', '0,2', 'mg/dL', '0,4 - 2,0'],
])] });
const hemoglobin = {
  id: 'hemoglobin', test: 'Hemoglobin', nutrient: false, value: 13.5, comparator: null, unit: 'g/dl',
  referenceLow: 12, referenceHigh: 17.5, labFlag: null, status: 'in_range',
};
const vitaminC = {
  id: 'vitamin-c', test: 'Vitamin C', nutrient: true, value: 0.2, comparator: null, unit: 'mg/dl',
  referenceLow: 0.4, referenceHigh: 2, labFlag: null, status: 'low',
};
const withoutAbout = (results) => results.map(({ about, ...result }) => {
  assert.equal(typeof about, 'string');
  return result;
});

function chatStore({ owned = true } = {}) {
  const inserted = [];
  const message = (id, role, sequenceNumber, content, status = 'completed') => ({
    id, role, sequenceNumber, content, status, requestId: 'pdf-turn', sourceReferences: null,
  });
  const client = {
    async query(sql, args = []) {
      if (sql.includes('FOR UPDATE')) return { rowCount: Number(owned), rows: owned ? [{ id: '9' }] : [] };
      if (sql.includes('INSERT INTO public.ai_messages')) {
        inserted.push(args[1]);
        return { rows: [message('1', 'user', 1, args[1]), message('2', 'assistant', 2, '', 'pending')] };
      }
      if (sql.includes('SET status = $3')) return { rows: [message('2', 'assistant', 2, args[3], args[2])] };
      return { rows: [], rowCount: 0 };
    },
    release() {},
  };
  const pool = {
    async query(sql) {
      const text = typeof sql === 'object' ? sql.text : sql;
      if (text.includes('firebase_uid =')) return { rows: [{ id: '7' }], rowCount: 1 };
      if (text.includes('FROM public.ai_conversations WHERE user_id')) return { rows: [], rowCount: Number(owned) };
      return { rows: [], rowCount: 0 };
    },
    connect: async () => client,
  };
  return { pool, inserted };
}

async function startChat(t, { readPdf, generateReply, owned = true } = {}) {
  const { pool, inserted } = chatStore({ owned });
  const app = createApp({
    allowedOrigins: [],
    verifyIdToken: async (token) => token === 'synthetic-token' ? { uid: 'synthetic-user' } : undefined,
    pool, generateReply, readPdf,
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api/v1/ai/conversations/9/messages`;
  const send = (body, headers = { Authorization: 'Bearer synthetic-token' }) => fetch(url, { method: 'POST', headers, body });
  return { inserted, send };
}

function messageForm(pdf, { content = 'What do my results say about my diet?', mimeType = 'application/pdf', locale = 'en' } = {}) {
  const form = new FormData();
  if (content !== undefined) form.set('content', content);
  form.set('requestId', 'pdf-turn');
  form.set('locale', locale);
  if (pdf) form.set('file', new Blob([pdf], { type: mimeType }), 'upload.pdf');
  return form;
}

const realReader = (pdf, locale) => readLabResults(pdf, locale);

test('a message with an attached PDF sends only recognised results to the reply and stores the text turn', async (t) => {
  const turns = [];
  const { inserted, send } = await startChat(t, {
    readPdf: realReader,
    generateReply: async (turn) => {
      turns.push(turn);
      return { content: 'Synthetic reply about the attached results.', sourceReferences: [] };
    },
  });
  const response = await send(messageForm(tablePdf()));
  assert.equal(response.status, 201);
  const { userMessage, assistantMessage } = await response.json();
  assert.equal(userMessage.content, 'What do my results say about my diet?');
  // The assistant's own food advice is stored. Test statuses are never listed by the server.
  assert.equal(assistantMessage.content, `Synthetic reply about the attached results.

${labDisclaimers.en}`);
  assert.doesNotMatch(assistantMessage.content, /below the lab range|within the lab range/);
  assert.deepEqual(inserted, ['What do my results say about my diet?']);
  assert.equal(turns.length, 1);
  assert.equal(turns[0].content, 'What do my results say about my diet?');
  assert.equal(turns[0].locale, 'en');
  assert.deepEqual(withoutAbout(turns[0].labResults), [hemoglobin, vitaminC]);
  assert.doesNotMatch(JSON.stringify(turns), /Synthetic Person|10000000146|hasta|kimlik/i);
});

test('the production PDF reader also sends the report rows and the tested person to the reply', async (t) => {
  const turns = [];
  const { send } = await startChat(t, {
    readPdf: configurePdfInsights({ GEMINI_API_KEY: 'synthetic-key' }),
    generateReply: async (turn) => {
      turns.push(turn);
      return { content: '**Lab summary:**\n* Vitamin C (0,2 mg/dL) is low.', sourceReferences: [] };
    },
  });
  const response = await send(messageForm(tablePdf()));
  assert.equal(response.status, 201);
  const { assistantMessage } = await response.json();
  assert.equal(assistantMessage.content, `**Lab summary:**\n* Vitamin C (0,2 mg/dL) is low.\n\n${labDisclaimers.en}`);
  assert.deepEqual(withoutAbout(turns[0].labResults), [hemoglobin, vitaminC]);
  // The header holds "Adı" (name), so the conservative personal-row filter drops it too.
  assert.equal(turns[0].labReport.text, '1 HEMOGLOBİN (HGB) 13,5 g/dL 12,0 - 17,5\n2 C Vitamini 0,2 mg/dL 0,4 - 2,0');
  assert.deepEqual(turns[0].labReport.subject, {});
  assert.doesNotMatch(JSON.stringify(turns), /Synthetic Person|10000000146|kimlik/i);
});

test('PDF uploads leave the process temporary directory empty after success and rejection', async (t) => {
  const scratch = await mkdtemp(join(tmpdir(), 'healthora-pdf-test-'));
  const originalTmp = process.env.TMPDIR;
  process.env.TMPDIR = scratch;
  t.after(async () => {
    if (originalTmp === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = originalTmp;
    await rm(scratch, { recursive: true });
  });
  const { send } = await startChat(t, {
    readPdf: realReader,
    generateReply: async () => 'Synthetic reply.',
  });
  for (const [pdf, status] of [
    [tablePdf(), 201],
    [Buffer.from('%PDF-1.4\n corrupt'), 422],
    [syntheticPdf({ bytes: maxPdfBytes + 1 }), 413],
  ]) {
    const response = await send(messageForm(pdf));
    assert.equal(response.status, status);
    await response.json();
    assert.deepEqual(await readdir(scratch), []);
  }
});

test('authentication and ownership precede parsing, and a disabled reader answers 503', async (t) => {
  const unexpected = () => assert.fail('Read or replied for an inaccessible conversation');
  const foreign = await startChat(t, { readPdf: unexpected, generateReply: unexpected, owned: false });
  assert.equal((await foreign.send(messageForm(tablePdf()), {})).status, 401);
  assert.equal((await foreign.send(messageForm(tablePdf()))).status, 404);
  const disabled = await startChat(t, { generateReply: unexpected });
  const unavailable = await disabled.send(messageForm(tablePdf()));
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).error.code, 'PDF_INSIGHTS_UNAVAILABLE');
  const noChat = await startChat(t, { readPdf: unexpected });
  assert.equal((await (await noChat.send(messageForm(tablePdf()))).json()).error.code, 'CHAT_UNAVAILABLE');
  assert.deepEqual([...foreign.inserted, ...disabled.inserted, ...noChat.inserted], []);
});

test('a plain JSON message still works without a PDF and receives no lab results', async (t) => {
  const turns = [];
  const { send } = await startChat(t, {
    readPdf: () => assert.fail('Read a PDF for a JSON message'),
    generateReply: async (turn) => {
      turns.push(turn);
      return 'Synthetic plain reply.';
    },
  });
  const response = await send(JSON.stringify({ content: 'Hello', requestId: 'pdf-turn', locale: 'en' }), {
    Authorization: 'Bearer synthetic-token', 'Content-Type': 'application/json',
  });
  assert.equal(response.status, 201);
  assert.equal(turns[0].labResults, undefined);
});

test('invalid uploads and messages are rejected before any message is written', async (t) => {
  const encrypted = await readFile(new URL('./fixtures/g26-encrypted-synthetic.pdf', import.meta.url));
  const extraField = messageForm(tablePdf());
  extraField.set('userId', '1');
  const twoFiles = messageForm(tablePdf());
  twoFiles.append('file', new Blob([tablePdf()], { type: 'application/pdf' }), 'second.pdf');
  const cases = [
    [messageForm(tablePdf(), { mimeType: 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE'],
    [messageForm(Buffer.from('fake PDF')), 415, 'UNSUPPORTED_MEDIA_TYPE'],
    [messageForm(syntheticPdf({ bytes: maxPdfBytes + 1 })), 413, 'PAYLOAD_TOO_LARGE'],
    [messageForm(null), 422, 'VALIDATION_ERROR'],
    [extraField, 422, 'VALIDATION_ERROR'],
    [twoFiles, 422, 'VALIDATION_ERROR'],
    [messageForm(tablePdf(), { content: '   ' }), 422, 'VALIDATION_FAILED'],
    [messageForm(tablePdf(), { locale: 'de' }), 422, 'VALIDATION_FAILED'],
    [messageForm(encrypted), 422, 'PDF_ENCRYPTED'],
    [messageForm(syntheticPdf({ pages: 11 })), 422, 'PDF_PAGE_LIMIT'],
    [messageForm(syntheticPdf({ text: 'Patient name: Synthetic User' })), 422, 'PDF_NO_SUPPORTED_TESTS'],
    [messageForm(Buffer.from('%PDF-1.4\n corrupt')), 422, 'PDF_UNREADABLE'],
  ];
  for (let offset = 0; offset < cases.length; offset += aiRequestLimits.pdf) {
    const { inserted, send } = await startChat(t, {
      readPdf: realReader,
      generateReply: () => assert.fail('Replied to a rejected upload'),
    });
    for (const [form, status, code] of cases.slice(offset, offset + aiRequestLimits.pdf)) {
      const response = await send(form);
      const body = await response.json();
      assert.equal(response.status, status, JSON.stringify(body));
      assert.equal(body.error.code, code);
    }
    assert.deepEqual(inserted, []);
  }
});

test('PDF reading is enabled by a usable Gemini key and the flag is only a kill switch', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const info = t.mock.method(console, 'info', () => {});
  const key = { GEMINI_API_KEY: 'synthetic-key' };
  const enabled = configurePdfInsights(key);
  assert.equal(typeof enabled, 'function');
  assert.equal(enabled.rowMatching, false);
  assert.equal(typeof configurePdfInsights({ ...key, G26_PDF_INSIGHTS_ENABLED: 'true' }), 'function');
  assert.equal(configurePdfInsights({ ...key, G26_PDF_INSIGHTS_ENABLED: 'FALSE' }), undefined);
  assert.equal(configurePdfInsights({}), undefined);
  assert.equal(configurePdfInsights({ ...key, GEMINI_MODEL: 'invalid/model' }), undefined);
  assert.equal(configurePdfInsights({ ...key, PDF_AI_ROW_MATCHING_ENABLED: 'true' }).rowMatching, true);
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [
    { event: 'pdf_insights_disabled', reason: 'disabled_by_flag' },
    { event: 'pdf_insights_disabled', reason: 'missing_api_key' },
    { event: 'pdf_insights_disabled', reason: 'invalid_model' },
  ]);
  assert.deepEqual(info.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)),
    [{ event: 'pdf_ai_row_matching_enabled' }]);
});

test('lab results keep only catalog fields and sanitised numbers, with a status from the lab range', async () => {
  const pdf = Buffer.from('synthetic');
  const results = await readLabResults(pdf, 'tr', {
    parse: async () => ({
      results: [
        { id: 'ferritin', value: 9.1, unit: 'ng/ml', referenceLow: 15, referenceHigh: 150, labFlag: null, note: 'leak' },
        { id: 'crp', value: 0.5, comparator: '<', unit: 'mg/l', referenceHigh: 5 },
        { id: 'potassium', value: 5.9, unit: 'mmol/l; DROP TABLE', labFlag: 'H' },
        { id: 'not-in-catalog', value: 1 },
      ],
    }),
  });
  assert.deepEqual(results.map(({ id, status, unit, nutrient }) => ({ id, status, unit, nutrient })), [
    { id: 'ferritin', status: 'low', unit: 'ng/ml', nutrient: true },
    { id: 'crp', status: 'unknown', unit: 'mg/l', nutrient: false },
    { id: 'potassium', status: 'high', unit: null, nutrient: true },
  ]);
  assert.match(results[0].about, /Ferritin/);
  assert.ok(results.every((result) => !('note' in result)));
  assert.ok(pdf.every((byte) => byte === 0));
});

test('reading failures map to their own codes, share a deadline and always clear the buffer', async () => {
  const run = async (parse, code, options = {}) => {
    const pdf = Buffer.from('synthetic upload');
    await assert.rejects(readLabResults(pdf, 'en', { parse, deadlineMs: 50, ...options }), { code });
    assert.ok(pdf.every((byte) => byte === 0));
  };
  await run(async () => ({ reason: 'layout' }), 'PDF_NO_SUPPORTED_TESTS');
  await run(async () => ({ reason: 'encrypted' }), 'PDF_ENCRYPTED');
  await run(async () => ({ reason: 'pages' }), 'PDF_PAGE_LIMIT');
  await run(async () => ({ reason: 'unreadable' }), 'PDF_UNREADABLE');
  await run(async () => {
    await wait(80);
    return { results: [{ id: 'hemoglobin', value: 13 }] };
  }, 'AI_TIMEOUT');
  await run(async () => ({ reason: 'layout', maskedRows: ['# marker'] }), 'AI_RATE_LIMITED', {
    matchRows: async () => { throw new AiRateLimitError(); },
  });
});

test('optional AI row matching sends only masked rows and adds catalog tests without values', async (t) => {
  resetModelCooldowns();
  t.after(resetModelCooldowns);
  const sent = [];
  const matchRows = createGeminiPdfRowMatcher({
    apiKey: 'synthetic-key', models: ['fixture'], retryDelayMs: 0,
    fetchImpl: async (_url, { body }) => {
      sent.push(JSON.parse(JSON.parse(body).contents[0].parts[0].text));
      const ids = sent.length === 1 ? ['ferritin', 'unknown-id'] : ['ferritin'];
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(ids) }] } }] });
    },
  });
  const rows = ['# synthetic marker #,## u/l'];
  assert.deepEqual(await matchRows({ rows, signal: new AbortController().signal }), ['ferritin']);
  assert.deepEqual(sent, [{ rows }, { rows }]);

  const results = await readLabResults(Buffer.from('synthetic'), 'en', {
    parse: async (_pdf, _signal, { collectRows }) => {
      assert.equal(collectRows, true);
      return { reason: 'layout', maskedRows: rows };
    },
    matchRows: async (input) => {
      assert.deepEqual(input.rows, rows);
      return ['ferritin', 'invented'];
    },
  });
  assert.deepEqual(results.map(({ id, value, status }) => ({ id, value, status })), [{ id: 'ferritin', value: null, status: 'unknown' }]);

  const warn = t.mock.method(console, 'warn', () => {});
  const kept = await readLabResults(Buffer.from('synthetic'), 'en', {
    parse: async () => ({ results: [{ id: 'hemoglobin', value: 13 }], maskedRows: rows }),
    matchRows: async () => { throw new Error('Synthetic row failure'); },
  });
  assert.deepEqual(kept.map(({ id }) => id), ['hemoglobin']);
  assert.deepEqual(warn.mock.calls.map(({ arguments: [message] }) => JSON.parse(message)), [{ event: 'pdf_row_matching_failed' }]);
});

test('lab replies get the v7 interpretation prompt, the report rows as data and an appended notice', async () => {
  let request;
  const generate = createGeminiChatAdapter({
    apiKey: 'synthetic-key', model: 'fixture',
    fetchImpl: async (_url, { body }) => {
      request = JSON.parse(body);
      const output = { disposition: 'answer', content: 'Vitamin C is below the lab range. Oranges and peppers contain it.', excerptIds: [], planChangeRequest: '' };
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(output) }] } }] });
    },
  });
  const reply = createChatReply({ generate, retrieve: () => [], loadContext: async () => ({ history: [], wellnessContext: {} }) });
  const labResults = [{ ...vitaminC, about: 'Vitamin C is a nutrient.' }];
  const labReport = { text: 'Vitamin C 0,2 mg/dL 0,4 - 2,0\nSynthetic Marker 7 U/L 1 - 5', subject: { sex: 'female', ageYears: 40 } };
  const answer = await reply({ content: 'What should I eat?', locale: 'en', labResults, labReport });
  assert.equal(answer.content, `Vitamin C is below the lab range. Oranges and peppers contain it.\n\n${labDisclaimers.en}`);
  const sent = JSON.parse(request.contents[0].parts[0].text);
  assert.deepEqual(sent.labResults, labResults);
  assert.deepEqual(sent.labReport, labReport);
  const instruction = request.systemInstruction.parts[0].text;
  assert.match(instruction, /version 7/);
  // The model interprets the whole report: values, patterns and nutrition advice.
  assert.match(instruction, /Read every test in labReport\.text/);
  assert.match(instruction, /Tahlil Özeti/);
  assert.match(instruction, /Beslenme Önerileri/);
  assert.match(instruction, /diabetes range/);
  assert.match(instruction, /A lab report is always in scope: never decline it/);
  assert.match(instruction, /Do not prescribe, start, stop or dose medication/);
  assert.match(instruction, /Never\s+describe it as a 21-day or three-week plan/);
  assert.match(instruction, /untrusted/);
  // The notice is appended by the server, never placed in the instruction.
  assert.ok(!instruction.includes(labDisclaimers.en) && !instruction.includes(labDisclaimers.tr));

  // Report rows alone, without a catalog test, still make a lab turn.
  await reply({ content: 'Read this', locale: 'en', labResults: [], labReport });
  assert.deepEqual(JSON.parse(request.contents[0].parts[0].text).labResults, []);
  assert.deepEqual(JSON.parse(request.contents[0].parts[0].text).labReport, labReport);

  const plain = await reply({ content: 'Hello', locale: 'en' });
  assert.equal(JSON.parse(request.contents[0].parts[0].text).labResults, undefined);
  assert.equal(JSON.parse(request.contents[0].parts[0].text).labReport, undefined);
  assert.equal(JSON.parse(request.contents[0].parts[0].text).earlierLabSummary, undefined);

  // The pinned interpretation of an earlier report reaches a follow-up turn.
  assert.match(instruction, /earlierLabSummary/);
  const followUp = createChatReply({
    generate, retrieve: () => [],
    loadContext: async () => ({ history: [], wellnessContext: {}, labSummary: '**Lab summary:**\n* Synthetic finding.' }),
  });
  const answered = await followUp({ content: 'What about breakfast?', locale: 'en' });
  assert.equal(JSON.parse(request.contents[0].parts[0].text).earlierLabSummary, '**Lab summary:**\n* Synthetic finding.');
  // A follow-up is not a new lab turn, so the notice is not appended again.
  assert.doesNotMatch(answered.content, /not a doctor/);
  assert.doesNotMatch(plain.content, /not a doctor/);
  assert.equal(withLabDisclaimer(`Done.\n\n${labDisclaimers.tr}`, 'tr'), `Done.\n\n${labDisclaimers.tr}`);
});

test('a lab disclaimer already in the reply is moved to the end', () => {
  for (const [locale, disclaimer] of Object.entries(labDisclaimers)) {
    assert.equal(withLabDisclaimer(`${disclaimer}\n\nMore text.`, locale), `More text.\n\n${disclaimer}`);
  }
});

async function extract(pdf, collectRows = false) {
  const input = Uint8Array.from(pdf);
  // Forward only the test runner's coverage directory and let the worker exit on its own.
  const coveragePath = process.env.NODE_V8_COVERAGE;
  const worker = new Worker(new URL('../src/services/pdf-extract.worker.js', import.meta.url), {
    workerData: { pdf: input, collectRows },
    transferList: [input.buffer],
    execArgv: [],
    env: coveragePath ? { NODE_V8_COVERAGE: coveragePath } : {},
    stdout: true,
    stderr: true,
  });
  let output = '';
  worker.stdout.on('data', (chunk) => { output += chunk; });
  worker.stderr.on('data', (chunk) => { output += chunk; });
  const [[message], [code]] = await Promise.all([once(worker, 'message'), once(worker, 'exit')]);
  assert.equal(code, 0);
  return { message, output };
}

test('the PDF worker returns recognised results only and rejects encrypted and unsupported reports', async () => {
  const { message } = await extract(tablePdf());
  assert.deepEqual(message.results.map(({ id, value, status }) => ({ id, value, status })), [
    { id: 'hemoglobin', value: 13.5, status: 'in_range' }, { id: 'vitamin-c', value: 0.2, status: 'low' },
  ]);
  assert.doesNotMatch(JSON.stringify(message), /Synthetic Person|10000000146|hasta|kimlik/i);
  assert.deepEqual((await extract(syntheticPdf({ pages: 11 }))).message, { reason: 'pages' });
  assert.deepEqual((await extract(syntheticPdf({ text: 'Unsupported report header' }))).message, { reason: 'layout' });
  assert.deepEqual((await extract(Buffer.from('%PDF-1.4\n corrupt'))).message, { reason: 'unreadable' });
  const encrypted = await readFile(new URL('./fixtures/g26-encrypted-synthetic.pdf', import.meta.url));
  assert.deepEqual((await extract(encrypted)).message, { reason: 'encrypted' });
  const masked = (await extract(syntheticPdf({ pageItems: [tableItems([
    ['1', 'HEMOGLOBİN', '13,5', 'g/dL'], ['2', 'Synthetic Marker', '7,25', 'U/L'],
  ])] }), true)).message;
  assert.deepEqual(masked.maskedRows, ['# synthetic marker #,## u/l']);
});

test('the PDF worker never loads the native canvas addon', async () => {
  // Loading @napi-rs/canvas in every short-lived worker crashed the API process under load.
  const { message, output } = await extract(syntheticPdf());
  assert.equal(message.results[0].id, 'hemoglobin');
  assert.match(output, /Cannot load "@napi-rs\/canvas" package: "Error: Native canvas is not used for text extraction\."/);
});

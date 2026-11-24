import { addAbortListener } from 'node:events';
import { Worker } from 'node:worker_threads';
import { ApiError } from '../middleware/errors.js';
import { AiRateLimitError } from './gemini-chat.service.js';
import { pdfAnalyteExplanations } from './pdf-analytes.js';

const disclaimers = {
  en: 'This explanation does not replace professional medical advice.',
  tr: 'Bu açıklama profesyonel tıbbi tavsiyenin yerini tutmaz.',
};
const timeout = () => new ApiError(504, 'AI_TIMEOUT', 'The assistant did not respond in time.');
const upstreamFailure = () => new ApiError(502, 'AI_UPSTREAM_FAILED', 'The assistant could not complete the reply.');
// Each local reading outcome has its own code so the client can say what the user should do.
const readingFailures = {
  encrypted: ['PDF_ENCRYPTED', 'The PDF is password-protected or encrypted. Upload an unprotected copy.'],
  pages: ['PDF_PAGE_LIMIT', 'The PDF exceeds the 10-page limit.'],
  layout: ['PDF_NO_SUPPORTED_TESTS', 'No supported lab test with a result was found in the PDF text.'],
  unreadable: ['PDF_UNREADABLE', 'The PDF could not be read.'],
};
const readingFailure = (reason) => new ApiError(422, ...(readingFailures[reason] ?? readingFailures.unreadable));

async function parsePdf(pdf, signal, { collectRows = false } = {}) {
  signal.throwIfAborted();
  // Transfer only a buffer that holds exactly this upload. A slice of a shared or pooled buffer
  // is copied first so no unrelated memory reaches the worker, and the original is cleared.
  const exclusive = pdf.byteOffset === 0 && pdf.byteLength === pdf.buffer.byteLength;
  const data = exclusive ? new Uint8Array(pdf.buffer) : Uint8Array.from(pdf);
  if (!exclusive) pdf.fill(0);
  let worker;
  try {
    worker = new Worker(new URL('./pdf-extract.worker.js', import.meta.url), {
      workerData: { pdf: data, collectRows },
      transferList: [data.buffer],
      env: {},
      execArgv: [],
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: 128 },
    });
  } catch (error) {
    if (data.byteLength) data.fill(0);
    throw error;
  }
  worker.stdout.resume();
  worker.stderr.resume();
  try {
    return await new Promise((resolve, reject) => {
      usingAbort(signal, reject, (finish) => {
        worker.once('message', (result) => finish(resolve, result));
        worker.once('error', () => finish(resolve, { reason: 'unreadable' }));
        worker.once('exit', () => finish(resolve, { reason: 'unreadable' }));
      });
    });
  } finally {
    await worker.terminate();
  }
}

function usingAbort(signal, reject, subscribe) {
  signal.throwIfAborted();
  const listener = addAbortListener(signal, () => reject(timeout()));
  subscribe((settle, value) => {
    listener[Symbol.dispose]();
    settle(value);
  });
}

// Runs a provider call under the shared deadline. Late results are discarded.
function withinDeadline(signal, checkDeadline, call) {
  return new Promise((resolve, reject) => {
    usingAbort(signal, reject, (finish) => {
      Promise.resolve().then(() => {
        checkDeadline();
        return call();
      }).then(
        (value) => finish(resolve, value),
        (error) => finish(reject, error),
      );
    });
  });
}

// Optional AI row matching adds catalog IDs for masked rows the local reader did not recognise.
// It is best effort: a failure keeps the locally recognised IDs.
async function matchMaskedRows(maskedRows, matchRows, signal, checkDeadline) {
  if (!matchRows || !maskedRows?.length) return [];
  try {
    const ids = await withinDeadline(signal, checkDeadline, () => matchRows({ rows: [...maskedRows], signal }));
    return Array.isArray(ids) ? ids.filter((id) => pdfAnalyteExplanations.has(id)) : [];
  } catch (error) {
    checkDeadline();
    if (error instanceof AiRateLimitError) throw error;
    console.warn(JSON.stringify({ event: 'pdf_row_matching_failed' }));
    return [];
  }
}

export async function explainPdfUpload(pdf, locale, explain, {
  deadlineMs = 30_000, parse = parsePdf, now = () => performance.now(), matchRows = explain?.matchRows,
} = {}) {
  const controller = new AbortController();
  const { signal } = controller;
  const expiresAt = now() + deadlineMs;
  const timer = setTimeout(() => controller.abort(timeout()), deadlineMs);
  function checkDeadline() {
    if (now() >= expiresAt) controller.abort(timeout());
    signal.throwIfAborted();
  }
  try {
    const parsed = await parse(pdf, signal, { collectRows: Boolean(matchRows) });
    checkDeadline();
    const matched = await matchMaskedRows(parsed.maskedRows, matchRows, signal, checkDeadline);
    const analyteIds = [...new Set([...(parsed.analyteIds ?? []), ...matched])];
    if (!analyteIds.length) throw readingFailure(parsed.reason);
    let order;
    try {
      order = await withinDeadline(signal, checkDeadline, () => explain({ analyteIds: [...analyteIds], locale, signal }));
    } catch (error) {
      checkDeadline();
      if (error?.name === 'TimeoutError' || error?.status === 504) throw timeout();
      if (error instanceof AiRateLimitError) throw error;
      throw upstreamFailure();
    }
    checkDeadline();
    if (!Array.isArray(order) || order.length !== analyteIds.length) throw upstreamFailure();
    const remaining = new Set(analyteIds);
    const paragraphs = [];
    for (const id of order) {
      const text = pdfAnalyteExplanations.get(id)?.[locale];
      if (!remaining.delete(id) || !text) throw upstreamFailure();
      paragraphs.push(text);
    }
    return [...paragraphs, disclaimers[locale]].join('\n\n');
  } finally {
    clearTimeout(timer);
    if (pdf.byteLength) pdf.fill(0);
  }
}

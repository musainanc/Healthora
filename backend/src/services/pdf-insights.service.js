import { addAbortListener } from 'node:events';
import { Worker } from 'node:worker_threads';
import { ApiError } from '../middleware/errors.js';
import { AiRateLimitError } from './gemini-chat.service.js';
import { pdfAnalyteCatalog } from './pdf-analytes.js';
import { maxReportTextLength, rangeStatus, referenceOperators } from './pdf-reader.js';

const timeout = () => new ApiError(504, 'AI_TIMEOUT', 'The PDF could not be read in time.');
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
    return Array.isArray(ids) ? ids.filter((id) => pdfAnalyteCatalog.has(id)) : [];
  } catch (error) {
    checkDeadline();
    if (error instanceof AiRateLimitError) throw error;
    console.warn(JSON.stringify({ event: 'pdf_row_matching_failed' }));
    return [];
  }
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value) ? value : null;

// Only catalog fields and the numbers read for a recognised test leave this module. Row text,
// names, identifiers and dates never do. The status uses the lab's own printed range.
function toLabResult(result, locale) {
  const entry = pdfAnalyteCatalog.get(result.id);
  const { referenceOperator } = result;
  const measurement = {
    value: finite(result.value),
    comparator: ['<', '>', '≤', '≥'].includes(result.comparator) ? result.comparator : null,
    unit: typeof result.unit === 'string' && /^[a-z0-9%/.]{1,12}$/u.test(result.unit) ? result.unit : null,
    referenceLow: finite(result.referenceLow),
    referenceHigh: finite(result.referenceHigh),
    ...(referenceOperators.has(referenceOperator) && { referenceOperator }),
    labFlag: result.labFlag === 'H' || result.labFlag === 'L' ? result.labFlag : null,
  };
  return {
    id: result.id, test: entry.name, about: entry[locale], nutrient: entry.nutrient,
    ...measurement, status: rangeStatus(measurement),
  };
}

const subjectSexes = new Set(['male', 'female']);

function toReportSubject(subject) {
  const result = {};
  if (subjectSexes.has(subject?.sex)) result.sex = subject.sex;
  if (Number.isInteger(subject?.ageYears) && subject.ageYears >= 0 && subject.ageYears <= 120) result.ageYears = subject.ageYears;
  return result;
}

// Reads a PDF attached to a chat message for the assistant: the recognised catalog tests, plus
// the report rows (personal rows removed) and the tested person's sex and age when printed.
// Throws a 422 that tells the user what to do when nothing usable is found.
export async function readLabReportForChat(pdf, locale, options = {}) {
  const { results, parsed } = await readParsed(pdf, options);
  const reportText = typeof parsed.reportText === 'string' ? parsed.reportText.slice(0, maxReportTextLength) : '';
  if (!results.length && !reportText) throw readingFailure(parsed.reason);
  return {
    results: results.map((result) => toLabResult(result, locale)),
    ...(reportText && { report: { text: reportText, subject: toReportSubject(parsed.subject) } }),
  };
}

// Reads a PDF attached to a chat message. Returns the recognised lab results, or throws a 422
// that tells the user what to do. The upload buffer is cleared on every outcome.
export async function readLabResults(pdf, locale, options = {}) {
  const { results, parsed } = await readParsed(pdf, options);
  // A readable report with no catalog test has no failure reason of its own.
  if (!results.length) throw readingFailure(parsed.reason ?? (parsed.reportText ? 'layout' : undefined));
  return results.map((result) => toLabResult(result, locale));
}

async function readParsed(pdf, {
  deadlineMs = 15_000, parse = parsePdf, now = () => performance.now(), matchRows,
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
    const results = (parsed.results ?? []).filter(({ id }) => pdfAnalyteCatalog.has(id));
    // Tests found only by optional AI row matching have no readable value.
    const matched = await matchMaskedRows(parsed.maskedRows, matchRows, signal, checkDeadline);
    for (const id of matched) {
      if (!results.some((result) => result.id === id)) results.push({ id, value: null });
    }
    return { results, parsed };
  } finally {
    clearTimeout(timer);
    if (pdf.byteLength) pdf.fill(0);
  }
}

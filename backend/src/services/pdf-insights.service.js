import { addAbortListener } from 'node:events';
import { Worker } from 'node:worker_threads';
import { ApiError } from '../middleware/errors.js';

const disclaimers = {
  en: 'This explanation does not replace professional medical advice.',
  tr: 'Bu açıklama profesyonel tıbbi tavsiyenin yerini tutmaz.',
};
const timeout = () => new ApiError(504, 'AI_TIMEOUT', 'The assistant did not respond in time.');
const upstreamFailure = () => new ApiError(502, 'AI_UPSTREAM_FAILED', 'The assistant could not complete the reply.');

async function parsePdf(pdf, signal) {
  signal.throwIfAborted();
  const worker = new Worker(new URL('./pdf-extract.worker.js', import.meta.url), {
    workerData: new Uint8Array(pdf.buffer),
    transferList: [pdf.buffer],
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: 128 },
  });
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

const numericToken = /[+−-]?\d+(?:[.,]\d+)?(?:e[+−-]?\d+)?/gi;

function numericValues(text) {
  return [...text.normalize('NFKC').matchAll(numericToken)]
    .map(([value]) => Number(value.replace(',', '.').replaceAll('−', '-')));
}

function repeatsMeasurement(excerpt, content) {
  // The worker emits each row as "analyte: value unit". Read only the result,
  // since an analyte name or unit can contain digits of its own.
  const measurements = new Set(excerpt.split('\n').map((line) => numericValues(line.slice(line.indexOf(':') + 1))[0]));
  return numericValues(content).some((value) => measurements.has(value));
}

export async function explainPdfUpload(pdf, locale, explain, {
  deadlineMs = 30_000, parse = parsePdf, now = () => performance.now(),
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
    const { excerpt, reason } = await parse(pdf, signal);
    checkDeadline();
    if (!excerpt) {
      const message = reason === 'pages' ? 'The PDF exceeds the 10-page limit.' :
        'The PDF is unreadable or does not contain supported text-based lab measurements.';
      throw new ApiError(422, 'VALIDATION_ERROR', message);
    }
    let content;
    try {
      content = await new Promise((resolve, reject) => {
        usingAbort(signal, reject, (finish) => {
          Promise.resolve().then(() => {
            checkDeadline();
            return explain({ excerpt, locale, signal });
          }).then(
            (value) => finish(resolve, value),
            (error) => finish(reject, error),
          );
        });
      });
    } catch (error) {
      checkDeadline();
      if (error?.name === 'TimeoutError' || error?.status === 504) throw timeout();
      throw upstreamFailure();
    }
    checkDeadline();
    if (typeof content !== 'string' || !content.isWellFormed() || content.includes('\0') || !content.trim()) {
      throw upstreamFailure();
    }
    if (repeatsMeasurement(excerpt, content)) throw upstreamFailure();
    return `${content.trim()}\n\n${disclaimers[locale]}`;
  } finally {
    clearTimeout(timer);
    if (pdf.byteLength) pdf.fill(0);
  }
}

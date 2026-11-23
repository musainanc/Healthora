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

const numericAnalyteNames = /(?<![\p{L}\p{N}])(?:hba1c|a1c|b12|t4)(?![\p{L}\p{N}])/giu;
const quantityWords = new Set((
  'zero two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
  'eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion ' +
  'sifir iki uc dort bes alti yedi sekiz dokuz yirmi otuz kirk elli altmis yetmis seksen doksan ' +
  'milyon milyar bucuk'
).split(' '));
const contextDependentNumbers = new Set('one half quarter bir yuz yarim ceyrek'.split(' '));
const measurementUnits = new Set((
  'g mg ng pg kg l dl iu miu u fl mol mmol umol micromol mcmol percent yuzde per ' +
  'gram grams milligram milligrams miligram microgram micrograms mikrogram nanogram nanograms ' +
  'picogram picograms pikogram kilogram kilograms liter liters litre litres deciliter deciliters ' +
  'decilitre decilitres desilitre mole moles millimole millimoles milimol mikromol unit units birim'
).split(' '));
const turkishUnitEnding = /(?:dir|dan|di|da|in|mis|lik|lar|ler|[ai])$/u;

function hasNumericQuantity(content, locale) {
  const prose = content.normalize('NFKC').replace(numericAnalyteNames, '');
  if (/\p{N}/u.test(prose)) return true;

  // Fold accents and normalize Turkish dotless i so the vocabulary matches either spelling.
  const folded = prose.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');
  const words = folded.match(/\p{L}+/gu) ?? [];
  return words.some((word, index) => {
    if (quantityWords.has(word)) return true;
    const turkishNumber = locale === 'tr' && (word === 'on' || word === 'bin');
    if (!turkishNumber && !contextDependentNumbers.has(word)) return false;
    // "One" and "bir" also introduce qualitative phrases. Require a unit in that context.
    const next = words[index + 1] ?? '';
    return measurementUnits.has(next) || measurementUnits.has(next.replace(turkishUnitEnding, ''));
  });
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
    if (hasNumericQuantity(content, locale)) throw upstreamFailure();
    return `${content.trim()}\n\n${disclaimers[locale]}`;
  } finally {
    clearTimeout(timer);
    if (pdf.byteLength) pdf.fill(0);
  }
}

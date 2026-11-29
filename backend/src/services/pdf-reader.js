// Layout-independent lab report reader. It runs inside the PDF worker and returns the
// recognised catalog tests with their values, plus the report rows (personal rows removed) so
// the chat model can read the whole report.

// Matching form: NFKC, Turkish-aware case folding, accents removed, micro and power signs unified.
export function normalizeText(value) {
  return value.normalize('NFKC')
    .replace(/İ/g, 'i').replace(/I/g, 'ı')
    .toLocaleLowerCase('tr')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .replace(/[µμ]/g, 'u')
    .replace(/\^\s*(\d)/g, '$1')
    .replace(/[ \s]+/g, ' ')
    .trim();
}

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const boundaryBefore = '(?<![\\p{L}\\p{N}])';
const boundaryAfter = '(?![\\p{L}\\p{N}])';

// Words that may stand between a label and its result: flags, specimen and method names.
const fillerWords = new Set([
  'h', 'l', 'hh', 'll', 'high', 'low', 'yuksek', 'dusuk', 'serum', 'plazma', 'plasma', 'kan', 'blood',
  'tam', 'aclik', 'fasting', 'sonuc', 'result', 'value', 'deger', 'total',
]);
const resultValue = /^\d{1,6}(?:[.,]\d{1,5})?$/;

export function createLabelMatcher(definitions) {
  const idsByLabel = new Map();
  for (const { id, labels } of definitions) {
    for (const label of labels) {
      const normalized = normalizeText(label);
      if (normalized && !idsByLabel.has(normalized)) idsByLabel.set(normalized, id);
    }
  }
  // Longest label first, so "hemoglobin a1c" wins over "hemoglobin" at the same position.
  const labels = [...idsByLabel.keys()].sort((left, right) => right.length - left.length);
  const pattern = new RegExp(`${boundaryBefore}(${labels.map(escape).join('|')})${boundaryAfter}`, 'gu');
  return (row) => [...row.matchAll(pattern)].map((match) => ({
    id: idsByLabel.get(match[1]),
    start: match.index,
    end: match.index + match[0].length,
  }));
}

const toNumber = (text) => Number(text.replace(',', '.'));
const number = String.raw`(\d{1,6}(?:[.,]\d{1,5})?)`;
const rangePattern = new RegExp(String.raw`${number}\s*[-–]\s*${number}`, 'u');
const referenceLimitPattern = new RegExp(String.raw`([<>]=?|[≤≥])\s*${number}`, 'u');
export const referenceOperators = new Set(['<', '<=', '≤', '>', '>=', '≥']);
const highFlags = new Set(['h', 'hh', 'high', 'yuksek']);
const lowFlags = new Set(['l', 'll', 'low', 'dusuk']);
// Units are short tokens such as g/dl, mg/dl, ng/ml, u/l, %, fl or 103/ul. Anything else is dropped.
const unitPattern = /^(?:%|[a-z]{1,5}(?:\/[a-z0-9.]{1,6})?|10\d{1,2}\/[a-z]{1,3})$/u;

// Reads the result after a label: its value and comparison sign, then the unit, the lab's
// H/L flag and the lab's own reference range from the rest of the row.
function readMeasurement(prefix, run, after) {
  const comparator = /([<>≤≥])\s*$/u.exec(prefix)?.[1] ?? null;
  const tokens = after.split(/\s+/u).filter(Boolean);
  let labFlag = null;
  let unit = null;
  for (const token of tokens.slice(0, 4)) {
    const word = token.replace(/[()*,;]+/gu, '');
    if (!labFlag && highFlags.has(word)) labFlag = 'H';
    else if (!labFlag && lowFlags.has(word)) labFlag = 'L';
    else if (!unit && unitPattern.test(word)) unit = word;
  }
  let referenceLow = null;
  let referenceHigh = null;
  let referenceOperator;
  const range = rangePattern.exec(after);
  if (range) {
    [referenceLow, referenceHigh] = [toNumber(range[1]), toNumber(range[2])];
  } else {
    const limit = referenceLimitPattern.exec(after);
    if (limit) {
      referenceOperator = limit[1];
      if (referenceOperator.startsWith('<') || referenceOperator === '≤') referenceHigh = toNumber(limit[2]);
      else referenceLow = toNumber(limit[2]);
    }
  }
  if (referenceLow !== null && referenceHigh !== null && referenceLow > referenceHigh) referenceLow = referenceHigh = null;
  return { value: toNumber(run), comparator, unit, referenceLow, referenceHigh,
    ...(referenceOperator && { referenceOperator }), labFlag };
}

// Compares a value with the lab's own reference range, or its H/L flag when no range is
// printed. Healthora never supplies a range itself.
export function rangeStatus({ value, comparator, referenceLow, referenceHigh, referenceOperator, labFlag }) {
  const flagged = labFlag === 'H' ? 'high' : labFlag === 'L' ? 'low' : 'unknown';
  if (value === null || comparator) return flagged;
  if (referenceLow !== null && (value < referenceLow || (value === referenceLow && referenceOperator === '>'))) return 'low';
  if (referenceHigh !== null && (value > referenceHigh || (value === referenceHigh && referenceOperator === '<'))) return 'high';
  if (referenceLow !== null || referenceHigh !== null) return 'in_range';
  return flagged;
}

// Splits a segment at its first numeric run. The text before it may contain only fillers,
// punctuation, comparison signs and one parenthesised abbreviation or specimen.
function readLeadingResult(segment) {
  const numeric = /\d[\d.,/:\-–]*\d|\d/u.exec(segment);
  if (!numeric) return { found: false, prefixOk: isFillerPrefix(segment) };
  const prefix = segment.slice(0, numeric.index);
  if (!isFillerPrefix(prefix)) return { found: false, prefixOk: false };
  const run = numeric[0];
  const after = segment.slice(numeric.index + run.length);
  // Dates, times, ranges and long identifiers are not results.
  if (!resultValue.test(run)) return { found: false, prefixOk: true, rejected: true };
  // A range without a preceding result, for example "12,0 - 17,5", is reference text only.
  if (/^\s*[-–]\s*\d/u.test(after)) return { found: false, prefixOk: true, rejected: true };
  return { found: true, measurement: readMeasurement(prefix, run, after) };
}

function isFillerPrefix(prefix) {
  const withoutGroups = prefix.replace(/\([^()]{0,40}\)|\[[^[\]]{0,40}\]/gu, ' ');
  const words = withoutGroups.split(/[\s:=*#<>≤≥|]+/u).filter(Boolean);
  if (words.some((word) => /\d/u.test(word))) return false;
  return words.every((word) => fillerWords.has(withoutTrailingPunctuation(word)) || /^[\p{P}\p{S}]+$/u.test(word));
}

function withoutTrailingPunctuation(word) {
  let end = word.length;
  while (end > 0 && '.,;!'.includes(word[end - 1])) end -= 1;
  return word.slice(0, end);
}

// Returns catalog IDs whose label is followed by a numeric result in the same row, or at
// the start of the next row when the label ends its row.
export function findAnalyteIds(rows, matchLabels) {
  const ids = new Set();
  const measurements = new Map();
  const recognised = new Set();
  const keep = (id, measurement) => {
    ids.add(id);
    // The first result for a test wins, so a later mention cannot replace it.
    if (!measurements.has(id)) measurements.set(id, measurement);
  };
  rows.forEach((row, index) => {
    const matches = matchLabels(row);
    matches.forEach((match, position) => {
      const end = matches[position + 1]?.start ?? row.length;
      const result = readLeadingResult(row.slice(match.end, end));
      if (result.found) {
        keep(match.id, result.measurement);
        recognised.add(index);
        return;
      }
      const endsRow = position === matches.length - 1 && result.prefixOk && !result.rejected;
      const next = rows[index + 1];
      // The next row must hold only the value, so a numbered row of another test is not used.
      const nextResult = endsRow && next && !matchLabels(next).length ? readLeadingResult(next) : null;
      if (nextResult?.found) {
        keep(match.id, nextResult.measurement);
        recognised.add(index);
        recognised.add(index + 1);
      }
    });
  });
  return { ids, measurements, recognised };
}

// Groups positioned text items into rows: same page, y within a font-height tolerance,
// then sorted by x. Items without position data fall back to reading order.
export function buildPositionedRows(items) {
  const cells = items.filter((item) => typeof item?.str === 'string' && item.str.trim())
    .map((item, order) => {
      const transform = Array.isArray(item.transform) ? item.transform : [];
      const height = Math.abs(Number(item.height) || Number(transform[3]) || 10);
      return { text: item.str, x: Number(transform[4]) || 0, y: Number(transform[5]) || 0, height, order };
    })
    .sort((left, right) => right.y - left.y || left.x - right.x || left.order - right.order);
  const rows = [];
  for (const cell of cells) {
    const row = rows.at(-1);
    if (row && Math.abs(row.y - cell.y) <= Math.max(1, Math.min(row.height, cell.height) * 0.5)) {
      row.cells.push(cell);
    } else {
      rows.push({ y: cell.y, height: cell.height, cells: [cell] });
    }
  }
  return rows.map(({ cells: rowCells }) => rowCells.sort((left, right) => left.x - right.x || left.order - right.order)
    .map(({ text }) => text).join(' '));
}

// The previous reader's view: text in content order, split where PDF.js reports an end of line.
export function buildEolLines(items) {
  return items.map((item) => typeof item?.str === 'string' ? item.str + (item.hasEOL ? '\n' : ' ') : '')
    .join('').split('\n');
}

const personalData = new RegExp(`${boundaryBefore}(?:${[
  'ad', 'adi', 'soyad', 'soyadi', 'isim', 'name', 'surname', 'tc', 't\\.c', 'kimlik', 'tckn', 'national id',
  'identity', 'dogum', 'birth', 'dob', 'protokol', 'protocol', 'barkod', 'barcode', 'patient', 'hasta',
  'doctor', 'doktor', 'dr', 'hekim', 'physician', 'telefon', 'phone', 'tel', 'gsm', 'adres', 'address',
  'e-?posta', 'e-?mail', 'mail', 'sicil', 'dosya no', 'file no', 'kayit no', 'record no',
].join('|')})${boundaryAfter}`, 'u');

export const maxMaskedRows = 40;
const maxMaskedRowLength = 120;

// Rows the local reader did not recognise and that contain a digit, with personal rows
// dropped and every digit masked. Used only when optional AI row matching is enabled.
export function maskUnrecognisedRows(rows, recognised) {
  const masked = new Set();
  rows.forEach((row, index) => {
    if (recognised.has(index) || !/\d/u.test(row) || personalData.test(row) || /@/u.test(row)) return;
    const text = row.replace(/\d/gu, '#').slice(0, maxMaskedRowLength).trim();
    if (/\p{L}/u.test(text) && masked.size < maxMaskedRows) masked.add(text);
  });
  return [...masked];
}

export const maxReportTextLength = 12_000;
const sexWords = new Map([['erkek', 'male'], ['male', 'male'], ['kadin', 'female'], ['female', 'female']]);
const sexPattern = /(?:cinsiyet(?:i)?|sex|gender)\s*(?::\s*)?(erkek|kadin|male|female)(?![\p{L}])/u;
const birthPattern = /(?:dogum tarihi|birth date|date of birth|dob)\s*(?::\s*)?(\d{1,2})[./-](\d{1,2})[./-](\d{4})/u;

// The sex and approximate age of the person tested. The report may belong to someone other than
// the signed-in user, for example a parent, and these change how results are read.
export function readReportSubject(rows, today = new Date()) {
  const subject = {};
  for (const row of rows) {
    const sex = sexPattern.exec(row)?.[1];
    if (sex && !subject.sex) subject.sex = sexWords.get(sex);
    const birth = birthPattern.exec(row);
    if (birth && subject.ageYears === undefined) {
      const [day, month, year] = [Number(birth[1]), Number(birth[2]), Number(birth[3])];
      let age = today.getFullYear() - year;
      if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age -= 1;
      if (age >= 0 && age <= 120) subject.ageYears = age;
    }
  }
  return subject;
}

// The report as table rows for the chat model. Rows with personal details (names, identity
// numbers, birth dates, contacts) are dropped and long digit runs are redacted.
export function buildReportText(pages) {
  const rows = pages.flatMap((items) => buildPositionedRows(items));
  const kept = [];
  let length = 0;
  for (const row of rows) {
    const normalized = normalizeText(row);
    if (!normalized || personalData.test(normalized) || /@/u.test(row)) continue;
    const text = row.replace(/\d[\d ]{8,}\d/gu, '[redacted]').trim();
    if (length + text.length + 1 > maxReportTextLength) break;
    kept.push(text);
    length += text.length + 1;
  }
  return { text: kept.join('\n'), subject: readReportSubject(rows.map(normalizeText)) };
}

const isSpace = (char) => char !== undefined && /\s/u.test(char);

function skipSpaces(text, index) {
  let next = index;
  while (isSpace(text[next])) next += 1;
  return next;
}

// A "name result ... low - high" row: two letters, then a number followed by whitespace, then a
// number, a dash and a digit. PDF text is untrusted, so the row is scanned once instead of being
// matched with a backtracking pattern.
function looksLikeLabRow(row) {
  const name = /\p{L}{2}/u.exec(row);
  if (!name) return false;
  let hasResult = false;
  for (const { index, 0: number } of row.matchAll(/\d[\d.,]*/gu)) {
    const end = index + number.length;
    if (hasResult) {
      const dash = skipSpaces(row, end);
      if ((row[dash] === '-' || row[dash] === '–') && /\d/u.test(row[skipSpaces(row, dash + 1)] ?? '')) return true;
    } else if (index >= name.index + 2 && isSpace(row[end])) {
      hasResult = true;
    }
  }
  return false;
}

// A report with at least two such rows reads as a lab table even when none of its tests is in
// the catalog.
export function looksLikeLabTable(text) {
  return text.split('\n').filter(looksLikeLabRow).length >= 2;
}

export function readLabReport(pages, matchLabels, { collectRows = false } = {}) {
  // Insert an empty row at each page boundary so the next-row fallback cannot cross it.
  const positioned = pages.flatMap((items) => [...buildPositionedRows(items).map(normalizeText), '']);
  const eol = pages.flatMap((items) => [...buildEolLines(items).map(normalizeText).filter(Boolean), '']);
  const fromRows = findAnalyteIds(positioned, matchLabels);
  const fromLines = findAnalyteIds(eol, matchLabels);
  const analyteIds = [...new Set([...fromRows.ids, ...fromLines.ids])];
  // The positioned view is preferred. The end-of-line view only fills in tests it missed.
  const results = analyteIds.map((id) => {
    const measurement = fromRows.measurements.get(id) ?? fromLines.measurements.get(id);
    return { id, ...measurement, status: rangeStatus(measurement) };
  });
  const report = buildReportText(pages);
  return {
    results,
    ...(report.text && { reportText: report.text, subject: report.subject }),
    ...(collectRows && { maskedRows: maskUnrecognisedRows(positioned, fromRows.recognised) }),
  };
}

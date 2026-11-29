import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfAnalyteIds, matchPdfAnalyteLabels } from '../src/services/pdf-analytes.js';
import { extractLabReport } from '../src/services/pdf-extract.js';
import { readLabReportForChat, readLabResults } from '../src/services/pdf-insights.service.js';
import {
  findAnalyteIds, looksLikeLabTable, maskUnrecognisedRows, normalizeText, rangeStatus, readLabReport, readReportSubject,
} from '../src/services/pdf-reader.js';
import { syntheticPdf, tableItems } from './helpers/pdf-fixture.js';

// All reports below are synthetic. Names, identifiers and values are invented.
// The worker runs this same function. The worker boundary itself is covered by the privacy
// test below and by the route tests.
const extract = (pdf, collectRows = false) => extractLabReport(Uint8Array.from(pdf), { collectRows });

const ids = ({ results }) => results.map(({ id }) => id).sort();
const measure = (row) => Object.fromEntries(findAnalyteIds([normalizeText(row)], matchPdfAnalyteLabels).measurements);
const read = (rows) => [...findAnalyteIds(rows.map(normalizeText), matchPdfAnalyteLabels).ids].sort();

test('normalisation folds Turkish case, accents, micro signs, powers and spacing', () => {
  assert.equal(normalizeText('HEMOGLOBİN'), 'hemoglobin');
  assert.equal(normalizeText('HEMOGLOBIN'), 'hemoglobin');
  assert.equal(normalizeText('AÇLIK  KAN ŞEKERİ'), 'aclik kan sekeri');
  assert.equal(normalizeText('Lökosit 10³/µL'), 'lokosit 103/ul');
  assert.equal(normalizeText('10^3/μL'), '103/ul');
  assert.equal(normalizeText('ﬁbrinojen'), 'fibrinojen');
});

test('a single-line layout keeps working', async () => {
  assert.deepEqual(ids(await extract(syntheticPdf({ text: 'Hemoglobin: 13.5 g/dL' }))), ['hemoglobin']);
});

test('a multi-column table with row numbers, abbreviations and Turkish upper case is read by position', async () => {
  const pdf = syntheticPdf({ pageItems: [[
    ...tableItems([
      ['No', 'Test Adı', 'Sonuç', 'Birim', 'Referans Aralığı'],
      ['1', 'HEMOGLOBİN (HGB)', '13,5', 'g/dL', '12,0 - 17,5'],
      ['2', 'GLUKOZ', '95', 'mg/dL', '70 - 100'],
      ['3', 'ALT (SGPT)', '22', 'U/L', ''],
      ['4', 'Serbest T4', '1,2', 'ng/dL', ''],
    ]),
    // A second table on the right half of the same rows.
    ...tableItems([['25-OH Vitamin D', '31,4', 'ng/mL'], ['Total Kolesterol', '180', 'mg/dL']],
      { top: 744, columns: [430, 530, 570] }),
  ]] });
  assert.deepEqual(ids(await extract(pdf)), ['alt', 'cholesterol', 'free-t4', 'glucose', 'hemoglobin', 'vitamin-d']);
});

test('a label and its value on separate lines are matched, but a numbered row of another test is not', () => {
  assert.deepEqual(read(['HEMOGLOBİN', '13,5 g/dL']), ['hemoglobin']);
  assert.deepEqual(read(['Ferritin', '2 Glukoz 95 mg/dL']), ['glucose']);
  assert.deepEqual(read(['Ferritin', 'Referans aralığına bakınız']), []);
});

test('decimal commas, comparison signs and H/L flags count as result evidence', () => {
  assert.deepEqual(read(['CRP <0,5 mg/L']), ['crp']);
  assert.deepEqual(read(['CRP: ≤ 0,5 mg/L']), ['crp']);
  assert.deepEqual(read(['Kreatinin H 1,45 mg/dL']), ['creatinine']);
  assert.deepEqual(read(['Ferritin 9,1 L ng/mL']), ['ferritin']);
  assert.deepEqual(read(['AKŞ 101 mg/dL', 'Sedimantasyon 12 mm/saat']), ['esr', 'glucose']);
});

test('a table split across pages is read on every page', async () => {
  const pdf = syntheticPdf({ pageItems: [
    tableItems([['Test', 'Sonuç'], ['1', 'Lökosit', '6,8'], ['2', 'Trombosit', '250']], { columns: [40, 70, 260] }),
    tableItems([['Test', 'Sonuç'], ['3', 'Nötrofil', '3,9'], ['4', 'HDL Kolesterol', '52']], { columns: [40, 70, 260] }),
  ] });
  assert.deepEqual(ids(await extract(pdf)), ['hdl', 'neutrophils', 'platelets', 'wbc']);
});

test('a label cannot take a standalone result from the next page', async () => {
  const pdf = syntheticPdf({ pageItems: [
    tableItems([['Vitamin C']]),
    tableItems([['2'], ['Ferritin 9']]),
  ] });
  assert.deepEqual(ids(await extract(pdf)), ['ferritin']);
});

test('equality follows the lab reference operator through the worker and service', async () => {
  for (const [referenceOperator, status] of [
    ['<', 'high'], ['≤', 'in_range'], ['<=', 'in_range'],
    ['>', 'low'], ['≥', 'in_range'], ['>=', 'in_range'],
  ]) {
    // The fixture uses ASCII PDF text. Test Unicode signs directly in the reader.
    const row = `ALT 40 U/L ${referenceOperator}40`;
    const measurement = measure(row).alt;
    assert.equal(rangeStatus(measurement), status, row);
    assert.equal(measurement.referenceOperator, referenceOperator, row);
    if (/^[<>]=?$/.test(referenceOperator)) {
      const [result] = await readLabResults(syntheticPdf({ text: row }), 'en');
      assert.equal(result.status, status, row);
      assert.equal(result.referenceOperator, referenceOperator, row);
    }
  }
});

test('header and description rows without a value never match', () => {
  assert.deepEqual(read([
    'Hemogram', 'Glukoz', 'Test Adı Sonuç Birim',
    'Hemoglobin değeri için doktorunuza 2 kez danışın',
    'Hemoglobin 12,0 - 17,5',
  ]), []);
});

test('date-like and national-ID-like numbers are not results', () => {
  assert.deepEqual(read([
    'Glukoz 12.05.2024', 'Hemoglobin 2024-05-12', 'Kreatinin 12/05/24', 'TSH 10:45',
    'Hemoglobin 12345678901', 'Ferritin 1.234.567',
  ]), []);
});

test('"Hemoglobin A1c" and "Hemoglobin" are recognised separately', () => {
  assert.deepEqual(read(['Hemoglobin A1c 5,4 %']), ['a1c']);
  assert.deepEqual(read(['Hemoglobin 13,5 g/dL']), ['hemoglobin']);
  assert.deepEqual(read(['HbA1c 5,4 %', 'Hemoglobin 13,5 g/dL']), ['a1c', 'hemoglobin']);
  assert.deepEqual(read(['Hemoglobin A1c']), []);
});

test('values, units, flags and the lab printed reference range are read from the result row', () => {
  assert.deepEqual(measure('1 HEMOGLOBİN (HGB) 13,5 g/dL 12,0 - 17,5'), {
    hemoglobin: { value: 13.5, comparator: null, unit: 'g/dl', referenceLow: 12, referenceHigh: 17.5, labFlag: null },
  });
  assert.deepEqual(measure('C Vitamini 0,2 L mg/dL 0,4-2,0')['vitamin-c'], {
    value: 0.2, comparator: null, unit: 'mg/dl', referenceLow: 0.4, referenceHigh: 2, labFlag: 'L',
  });
  assert.deepEqual(measure('25-OH Vitamin D 18 ng/mL > 30')['vitamin-d'], {
    value: 18, comparator: null, unit: 'ng/ml', referenceLow: 30, referenceHigh: null, referenceOperator: '>', labFlag: null,
  });
  assert.deepEqual(measure('CRP <0,5 mg/L < 5').crp, {
    value: 0.5, comparator: '<', unit: 'mg/l', referenceLow: null, referenceHigh: 5, referenceOperator: '<', labFlag: null,
  });
  assert.equal(measure('Çinko 95 µg/dL 70-120').zinc.unit, 'ug/dl');
  // An inverted range is not trusted.
  assert.equal(measure('Ferritin 40 ng/mL 150 - 15').ferritin.referenceLow, null);
});

test('the status follows only the lab range or flag, never a range of our own', () => {
  const at = (value, extra = {}) => rangeStatus({ value, comparator: null, referenceLow: 10, referenceHigh: 20, labFlag: null, ...extra });
  assert.equal(at(9.9), 'low');
  assert.equal(at(20.1), 'high');
  assert.equal(at(10), 'in_range');
  assert.equal(at(20), 'in_range');
  assert.equal(at(5, { referenceLow: null, referenceHigh: null }), 'unknown');
  assert.equal(at(5, { referenceLow: null, referenceHigh: null, labFlag: 'L' }), 'low');
  assert.equal(at(0.5, { comparator: '<' }), 'unknown');
  assert.equal(at(null), 'unknown');
});

test('only recognised tests leave the worker, and only masked rows reach AI row matching', async () => {
  const pdf = () => syntheticPdf({ pageItems: [tableItems([
    ['Hasta Adı', 'Synthetic Person'],
    ['TC Kimlik No', '10000000146'],
    ['Doğum Tarihi', '01.01.1990'],
    ['1', 'HEMOGLOBİN', '13,5', 'g/dL', '12,0 - 17,5'],
    ['2', 'Synthetic Marker', '7,25', 'U/L'],
    ['3', 'Telefon', '0500 000 00 00'],
  ])] });
  const catalog = new Set(pdfAnalyteIds);
  const personal = /synthetic person|10000000146|1990|0500|kimlik|telefon|hasta|marker/i;
  for (const rowMatching of [false, true]) {
    const rowInputs = [];
    const matchRows = rowMatching ? async ({ rows }) => {
      rowInputs.push(rows);
      return [];
    } : undefined;
    // The default parser runs the production worker.
    const results = await readLabResults(pdf(), 'tr', { matchRows });
    assert.deepEqual(results.map(({ id, value, unit, status }) => ({ id, value, unit, status })),
      [{ id: 'hemoglobin', value: 13.5, unit: 'g/dl', status: 'in_range' }]);
    assert.ok(results.every(({ id }) => catalog.has(id)));
    assert.doesNotMatch(JSON.stringify(results), personal);
    assert.deepEqual(rowInputs, rowMatching ? [['# synthetic marker #,## u/l']] : []);
    assert.doesNotMatch(JSON.stringify(rowInputs), /synthetic person|10000000146|1990|0500|\d/i);
  }
});

test('masked rows drop personal rows, mask every digit and are bounded', () => {
  const rows = [
    'protokol no 123456', 'dr. synthetic 5', 'e-posta synthetic@example.test 1', 'synthetic marker 7,25 u/l',
    'only words', ...Array.from({ length: 60 }, (_, index) => `marker ${'x'.repeat(index + 1)} 1,0`),
  ];
  const masked = maskUnrecognisedRows(rows, new Set());
  assert.equal(masked[0], 'synthetic marker #,## u/l');
  assert.equal(masked.length, 40);
  assert.ok(masked.every((row) => !/\d/.test(row)));
  const { maskedRows } = readLabReport([[{ str: 'Synthetic Marker 7,25', transform: [1, 0, 0, 1, 10, 10] }]],
    matchPdfAnalyteLabels, { collectRows: true });
  assert.deepEqual(maskedRows, ['synthetic marker #,##']);
});

test('the chat reader sends report rows without personal rows and reads the tested person', async () => {
  const pdf = () => syntheticPdf({ pageItems: [tableItems([
    ['Hasta Adı', 'Synthetic Person', 'Cinsiyet: Kadın'],
    ['TC Kimlik No', '10000000146'],
    ['Doğum Tarihi: 05.04.1972'],
    ['Telefon', '0500 000 00 00'],
    ['1', 'HEMOGLOBİN', '13,5', 'g/dL', '12,0 - 17,5'],
    ['2', 'Synthetic Marker', '7,25', 'U/L', '1,0 - 5,0'],
    ['Lab line 1000 2000 300 synthetic'],
  ])] });
  const { results, report } = await readLabReportForChat(pdf(), 'tr', { now: () => 0 });
  assert.deepEqual(results.map(({ id }) => id), ['hemoglobin']);
  // Every test row reaches the model, including tests outside the catalog.
  assert.match(report.text, /HEMOGLOBİN 13,5 g\/dL 12,0 - 17,5/);
  assert.match(report.text, /Synthetic Marker 7,25 U\/L 1,0 - 5,0/);
  assert.match(report.text, /\[redacted\] synthetic/);
  assert.doesNotMatch(report.text, /Synthetic Person|10000000146|1972|0500|Kimlik|Telefon|Hasta/i);
  assert.equal(report.subject.sex, 'female');
  assert.ok(Number.isInteger(report.subject.ageYears) && report.subject.ageYears >= 50);

  assert.deepEqual(readReportSubject(['cinsiyet: erkek', 'dogum tarihi: 31.12.2000'], new Date(2026, 11, 30)),
    { sex: 'male', ageYears: 25 });
  assert.deepEqual(readReportSubject(['sex: female dob 01/01/1990'], new Date(2026, 0, 1)), { sex: 'female', ageYears: 36 });
  assert.deepEqual(readReportSubject(['no subject here']), {});
});

test('a lab table outside the catalog is still read for chat, while plain text is not', async () => {
  const table = syntheticPdf({ pageItems: [tableItems([
    ['1', 'Synthetic Panel A', '7,25', 'U/L', '1,0 - 5,0'],
    ['2', 'Synthetic Panel B', '0,3', 'mg/L', '0,5 - 2,0'],
  ])] });
  const { results, report } = await readLabReportForChat(table, 'en');
  assert.deepEqual(results, []);
  assert.equal(report.text, '1 Synthetic Panel A 7,25 U/L 1,0 - 5,0\n2 Synthetic Panel B 0,3 mg/L 0,5 - 2,0');
  // The catalog-only reader keeps its previous answer.
  await assert.rejects(readLabResults(syntheticPdf({ pageItems: [tableItems([
    ['1', 'Synthetic Panel A', '7,25', 'U/L', '1,0 - 5,0'],
    ['2', 'Synthetic Panel B', '0,3', 'mg/L', '0,5 - 2,0'],
  ])] }), 'en'), { code: 'PDF_NO_SUPPORTED_TESTS' });
  await assert.rejects(readLabReportForChat(syntheticPdf({ pageItems: [tableItems([
    ['Synthetic letter without results'], ['Synthetic Panel A 7,25 U/L'],
  ])] }), 'en'), { code: 'PDF_NO_SUPPORTED_TESTS' });
  assert.equal(looksLikeLabTable('Panel A 7,25 U/L 1,0 - 5,0'), false);
  assert.equal(looksLikeLabTable('Panel A 7,25 U/L 1,0 - 5,0\nPanel B 3 mg 1 - 5'), true);
});

test('lab table and subject detection keep their row rules and stay linear on long rows', () => {
  const table = (row) => looksLikeLabTable(`${row}\n${row}`);
  for (const row of ['Panel 7,25 U/L 1,0 - 5,0', 'Panel 7 1–5', 'Panel 7\t1-\t5', 'Panel B12 300 200 -900']) {
    assert.equal(table(row), true, row);
  }
  // No result before the range, no name before the result, no digit after the dash, or one letter only.
  for (const row of ['Panel 1,0 - 5,0', '7 Pa 1 - 5', 'Panel 7 1 - x', 'P 7 1 - 5', 'Panel 7U 1 - 5', '']) {
    assert.equal(table(row), false, row);
  }
  // The reader receives normalized, lower-case rows.
  assert.deepEqual(readReportSubject(['gender  :  male', 'date of birth\t:\t02.03.1980'], new Date(2026, 2, 1)),
    { sex: 'male', ageYears: 45 });
  assert.deepEqual(readReportSubject(['sex: males']), {});

  const longRow = `ab ${'1'.repeat(40_000)} ${'2,'.repeat(40_000)} ${' '.repeat(40_000)}x`;
  const started = performance.now();
  assert.equal(looksLikeLabTable(`${longRow}\n${longRow}`), false);
  assert.deepEqual(readReportSubject([`sex${' '.repeat(40_000)}:${' '.repeat(40_000)}x`]), {});
  assert.ok(performance.now() - started < 1000);
});

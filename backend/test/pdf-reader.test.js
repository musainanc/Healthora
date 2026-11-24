import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pdfAnalyteIds, matchPdfAnalyteLabels } from '../src/services/pdf-analytes.js';
import { extractLabReport } from '../src/services/pdf-extract.js';
import { explainPdfUpload } from '../src/services/pdf-insights.service.js';
import { findAnalyteIds, maskUnrecognisedRows, normalizeText, readLabReport } from '../src/services/pdf-reader.js';
import { syntheticPdf, tableItems } from './helpers/pdf-fixture.js';

// All reports below are synthetic. Names, identifiers and values are invented.
// The worker runs this same function. The worker boundary itself is covered by the privacy
// test below and by the route tests.
const extract = (pdf, collectRows = false) => extractLabReport(Uint8Array.from(pdf), { collectRows });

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
  assert.deepEqual(await extract(syntheticPdf({ text: 'Hemoglobin: 13.5 g/dL' })), { analyteIds: ['hemoglobin'] });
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
  const { analyteIds } = await extract(pdf);
  assert.deepEqual(analyteIds.sort(), ['alt', 'cholesterol', 'free-t4', 'glucose', 'hemoglobin', 'vitamin-d']);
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
  assert.deepEqual((await extract(pdf)).analyteIds.sort(), ['hdl', 'neutrophils', 'platelets', 'wbc']);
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

test('only IDs and the locale reach the provider, and only masked rows reach AI row matching', async () => {
  const pdf = () => syntheticPdf({ pageItems: [tableItems([
    ['Hasta Adı', 'Synthetic Person'],
    ['TC Kimlik No', '10000000146'],
    ['Doğum Tarihi', '01.01.1990'],
    ['1', 'HEMOGLOBİN', '13,5', 'g/dL'],
    ['2', 'Synthetic Marker', '7,25', 'U/L'],
    ['3', 'Telefon', '0500 000 00 00'],
  ])] });
  const catalog = new Set(pdfAnalyteIds);
  const sensitive = /13,5|7,25|g\/dl|synthetic person|10000000146|1990|0500|kimlik|telefon|hasta/i;
  for (const rowMatching of [false, true]) {
    const providerInputs = [];
    const rowInputs = [];
    const explain = async ({ analyteIds, locale, signal }) => {
      providerInputs.push({ analyteIds, locale });
      assert.ok(signal instanceof AbortSignal);
      return analyteIds;
    };
    const matchRows = rowMatching ? async ({ rows }) => {
      rowInputs.push(rows);
      return [];
    } : undefined;
    // The default parser runs the production worker.
    const content = await explainPdfUpload(pdf(), 'tr', explain, { matchRows });
    assert.match(content, /Hemoglobin/);
    assert.deepEqual(providerInputs, [{ analyteIds: ['hemoglobin'], locale: 'tr' }]);
    assert.ok(providerInputs[0].analyteIds.every((id) => catalog.has(id)));
    assert.deepEqual(rowInputs, rowMatching ? [['# synthetic marker #,## u/l']] : []);
    assert.doesNotMatch(JSON.stringify({ providerInputs, rowInputs }), sensitive);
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

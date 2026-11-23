import { parentPort, workerData } from 'node:worker_threads';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Forward structured measurements only. Headers, patient data and arbitrary PDF prose stay local.
const analytes = [
  'complete blood count', 'hemoglobin', 'haemoglobin', 'hemoglobin a1c', 'hematocrit', 'haematocrit',
  'glucose', 'fasting glucose', 'creatinine', 'urea', 'bun', 'egfr', 'sodium', 'potassium', 'chloride',
  'calcium', 'magnesium', 'iron', 'ferritin', 'transferrin', 'vitamin d', 'vitamin b12', 'folate',
  'total cholesterol', 'cholesterol', 'hdl cholesterol', 'ldl cholesterol', 'triglycerides', 'tsh', 'free t4',
  'bilirubin', 'albumin', 'total protein', 'crp', 'alt', 'ast', 'alp', 'ggt', 'wbc', 'rbc', 'hgb', 'hct',
  'mcv', 'mch', 'mchc', 'rdw', 'plt', 'platelets', 'neutrophils', 'lymphocytes', 'monocytes',
  'eosinophils', 'basophils', 'hba1c', 'hematokrit', 'glukoz', 'kreatinin', 'üre',
  'sodyum', 'potasyum', 'kalsiyum', 'demir', 'kolesterol', 'trigliserid', 'trombosit',
  'lökosit', 'eritrosit', 'lenfosit', 'nötrofil', 'd vitamini', 'b12 vitamini',
];
const numericValue = '[+-]?\\d{1,6}(?:[.,]\\d{1,5})?';
const measurement = new RegExp(
  `^(${analytes.join('|')})[\\s:]+([<>≤≥]?\\s*${numericValue})` +
  `(?:\\s*(g/dL|g/L|mg/dL|mg/L|ng/mL|pg/mL|mmol/L|µmol/L|μmol/L|mIU/L|IU/L|U/L|fL|pg|%|10[³⁶]/[µμ]L))?` +
  `(?:\\s+${numericValue}\\s*[-–]\\s*${numericValue})?$`,
  'iu',
);
const maxExcerptLength = 12000;
const maxPages = 10;

async function extractMeasurements() {
  const pdf = getDocument({
    data: workerData,
    stopAtErrors: true,
    useSystemFonts: false,
    disableFontFace: true,
    useWasm: false,
    verbosity: 0,
  });
  try {
    const document = await pdf.promise;
    if (document.numPages > maxPages) return { reason: 'pages' };
    const { info } = await document.getMetadata();
    if (info.EncryptFilterName) return { reason: 'unreadable' };
    const lines = new Set();
    let length = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map((item) => item.str ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('');
      for (const line of text.split('\n')) {
        const match = measurement.exec(line.trim());
        if (!match) continue;
        const [, analyte, value, unit] = match;
        const safeLine = `${analyte}: ${value.trim()}${unit ? ` ${unit}` : ''}`;
        if (!lines.has(safeLine) && length + safeLine.length + 1 <= maxExcerptLength) {
          lines.add(safeLine);
          length += safeLine.length + 1;
        }
      }
    }
    return lines.size ? { excerpt: [...lines].join('\n') } : { reason: 'layout' };
  } finally {
    try {
      await pdf.destroy();
    } finally {
      // PDF.js takes ownership of the backing buffer. The caller terminates this worker.
      if (workerData.byteLength) workerData.fill(0);
    }
  }
}

try {
  parentPort.postMessage(await extractMeasurements());
} catch {
  parentPort.postMessage({ reason: 'unreadable' });
}

import { parentPort, workerData } from 'node:worker_threads';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { pdfAnalyteIdsByLabel } from './pdf-analytes.js';

const numericValue = '[+-]?\\d{1,6}(?:[.,]\\d{1,5})?';
const measurement = new RegExp(
  `^(${[...pdfAnalyteIdsByLabel.keys()].join('|')})[\\s:]+[<>≤≥]?\\s*${numericValue}` +
  `(?:\\s*(?:g/dL|g/L|mg/dL|mg/L|ng/mL|pg/mL|mmol/L|µmol/L|μmol/L|mIU/L|IU/L|U/L|fL|pg|%|10[³⁶]/[µμ]L))?` +
  `(?:\\s+${numericValue}\\s*[-–]\\s*${numericValue})?$`,
  'iu',
);
const maxPages = 10;

async function extractAnalyteIds() {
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
    const analyteIds = new Set();
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map((item) => item.str ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('');
      for (const line of text.split('\n')) {
        const label = measurement.exec(line.trim())?.[1];
        if (label) {
          const id = pdfAnalyteIdsByLabel.get(label.toLowerCase());
          if (id) analyteIds.add(id);
        }
      }
    }
    return analyteIds.size ? { analyteIds: [...analyteIds] } : { reason: 'layout' };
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
  parentPort.postMessage(await extractAnalyteIds());
} catch {
  parentPort.postMessage({ reason: 'unreadable' });
}

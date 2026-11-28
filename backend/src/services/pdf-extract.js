import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { matchPdfAnalyteLabels } from './pdf-analytes.js';
import { looksLikeLabTable, readLabReport } from './pdf-reader.js';

const maxPages = 10;

// Reads a PDF held in memory. Production calls this only inside the PDF worker, which returns
// the result to the main thread. The input bytes are cleared on every outcome.
export async function extractLabReport(data, { collectRows = false } = {}) {
  const pdf = getDocument({
    data,
    stopAtErrors: true,
    useSystemFonts: false,
    disableFontFace: true,
    useWasm: false,
    verbosity: 0,
  });
  try {
    let document;
    try {
      document = await pdf.promise;
    } catch (error) {
      return { reason: error?.name === 'PasswordException' ? 'encrypted' : 'unreadable' };
    }
    if (document.numPages > maxPages) return { reason: 'pages' };
    const { info } = await document.getMetadata();
    if (info.EncryptFilterName) return { reason: 'encrypted' };
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      pages.push((await page.getTextContent()).items);
    }
    const { results, maskedRows, reportText, subject } = readLabReport(pages, matchPdfAnalyteLabels, { collectRows });
    // The report rows go to the chat model, so a lab table outside the catalog can still be read.
    const report = reportText && (results.length || looksLikeLabTable(reportText)) ? { reportText, subject } : {};
    const found = results.length || report.reportText;
    if (maskedRows?.length) return found ? { results, maskedRows, ...report } : { reason: 'layout', maskedRows };
    return found ? { results, ...report } : { reason: 'layout' };
  } catch {
    return { reason: 'unreadable' };
  } finally {
    try {
      await pdf.destroy();
    } finally {
      // PDF.js takes ownership of the backing buffer.
      if (data.byteLength) data.fill(0);
    }
  }
}

import { createGeminiPdfRowMatcher } from '../services/gemini-pdf.service.js';
import { readLabReportForChat } from '../services/pdf-insights.service.js';
import { readGeminiSettings } from './gemini.js';

function disabled(reason) {
  // A clear startup warning. A chat message with a PDF then answers 503 PDF_INSIGHTS_UNAVAILABLE.
  console.warn(JSON.stringify({ event: 'pdf_insights_disabled', reason }));
  return undefined;
}

// Returns the reader for PDFs attached to chat messages. It is on whenever a usable Gemini
// configuration exists, because the chat reply that uses the results needs it.
// G26_PDF_INSIGHTS_ENABLED=false remains an explicit kill switch. Optional AI row matching
// needs PDF_AI_ROW_MATCHING_ENABLED=true.
export function configurePdfInsights(env = process.env) {
  if (env.G26_PDF_INSIGHTS_ENABLED?.trim().toLowerCase() === 'false') return disabled('disabled_by_flag');
  const { apiKey, models, usable } = readGeminiSettings(env);
  if (!usable) return disabled(apiKey ? 'invalid_model' : 'missing_api_key');
  let matchRows;
  if (env.PDF_AI_ROW_MATCHING_ENABLED?.trim().toLowerCase() === 'true') {
    matchRows = createGeminiPdfRowMatcher({ apiKey, models, hedgeMs: 6000 });
    console.info(JSON.stringify({ event: 'pdf_ai_row_matching_enabled' }));
  }
  const readPdf = (pdf, locale) => readLabReportForChat(pdf, locale, { matchRows });
  readPdf.rowMatching = Boolean(matchRows);
  return readPdf;
}

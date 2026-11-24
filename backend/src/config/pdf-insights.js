import { createGeminiStructuredGenerator } from '../services/gemini-chat.service.js';
import { createGeminiPdfAdapter, createGeminiPdfRowMatcher } from '../services/gemini-pdf.service.js';
import { readGeminiSettings } from './gemini.js';

function disabled(reason) {
  // A clear startup warning. The endpoint then answers 503 PDF_INSIGHTS_UNAVAILABLE.
  console.warn(JSON.stringify({ event: 'pdf_insights_disabled', reason }));
  return undefined;
}

// PDF insights are on whenever a usable Gemini configuration exists. G26_PDF_INSIGHTS_ENABLED=false
// remains an explicit kill switch. Optional AI row matching needs PDF_AI_ROW_MATCHING_ENABLED=true.
export function configurePdfInsights(env = process.env) {
  if (env.G26_PDF_INSIGHTS_ENABLED?.trim().toLowerCase() === 'false') return disabled('disabled_by_flag');
  const { apiKey, models, usable } = readGeminiSettings(env);
  if (!usable) return disabled(apiKey ? 'invalid_model' : 'missing_api_key');
  // Ordering a handful of IDs is quick, so a slow attempt starts the next model after 6 seconds.
  const generate = createGeminiStructuredGenerator({ apiKey, models, hedgeMs: 6000 });
  const explain = createGeminiPdfAdapter({ generate });
  if (env.PDF_AI_ROW_MATCHING_ENABLED?.trim().toLowerCase() === 'true') {
    explain.matchRows = createGeminiPdfRowMatcher({ generate });
    console.info(JSON.stringify({ event: 'pdf_ai_row_matching_enabled' }));
  }
  return explain;
}

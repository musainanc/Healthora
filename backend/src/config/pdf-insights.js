import { createGeminiPdfAdapter } from '../services/gemini-pdf.service.js';

export function configurePdfInsights(env = process.env) {
  if (env.G26_PDF_INSIGHTS_ENABLED !== 'true') return undefined;
  const apiKey = env.GEMINI_API_KEY?.trim();
  const model = env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  if (!apiKey || !/^[a-z0-9][a-z0-9.-]*$/i.test(model)) {
    console.warn(JSON.stringify({ event: 'pdf_insights_configuration_unavailable' }));
    return undefined;
  }
  return createGeminiPdfAdapter({ apiKey, model });
}

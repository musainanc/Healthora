import definitions from './pdf-analytes.json' with { type: 'json' };
import { createLabelMatcher } from './pdf-reader.js';

// Only fixed catalog text may become PDF insight content.
export const pdfAnalyteIds = definitions.map(({ id }) => id);

export const matchPdfAnalyteLabels = createLabelMatcher(definitions);

export const pdfAnalyteExplanations = new Map(definitions.map(({ id, en, tr }) => [id, { en, tr }]));

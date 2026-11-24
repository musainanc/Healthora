import definitions from './pdf-analytes.json' with { type: 'json' };
import { createLabelMatcher } from './pdf-reader.js';

export const pdfAnalyteIds = definitions.map(({ id }) => id);

export const matchPdfAnalyteLabels = createLabelMatcher(definitions);

// Display name, the vitamin or mineral flag, and short English and Turkish descriptions.
export const pdfAnalyteCatalog = new Map(definitions.map(({ id, name, nutrient, en, tr }) => [id, { name, nutrient, en, tr }]));

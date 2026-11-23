import definitions from './pdf-analytes.json' with { type: 'json' };

// Only fixed catalog text may become PDF insight content.
export const pdfAnalyteIdsByLabel = new Map(definitions.flatMap(({ id, labels }) =>
  labels.map((label) => [label, id])));

export const pdfAnalyteExplanations = new Map(definitions.map(({ id, en, tr }) => [id, { en, tr }]));

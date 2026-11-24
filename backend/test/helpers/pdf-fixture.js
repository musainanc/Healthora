// Synthetic PDF fixtures. Never use real reports here.

// WinAnsi covers Latin-1. These codes add the Turkish and comparison glyphs that it lacks.
const extraGlyphs = new Map([
  ['İ', [128, 'Idotaccent']], ['ı', [129, 'dotlessi']], ['Ş', [130, 'Scedilla']], ['ş', [131, 'scedilla']],
  ['Ğ', [132, 'Gbreve']], ['ğ', [133, 'gbreve']], ['≤', [134, 'lessequal']], ['≥', [135, 'greaterequal']],
  ['μ', [136, 'mu']], ['–', [150, 'endash']],
]);
const fontEncoding = `<< /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [${
  [...extraGlyphs.values()].sort(([left], [right]) => left - right).map(([code, name]) => `${code} /${name}`).join(' ')
}] >>`;

function encodeText(text) {
  return [...text].map((character) => {
    const extra = extraGlyphs.get(character)?.[0];
    const code = extra ?? character.codePointAt(0);
    if (extra === undefined && (code > 0xff || (code >= 0x80 && code < 0xa0))) {
      throw new Error(`Unsupported fixture character ${character}`);
    }
    return code.toString(16).padStart(2, '0');
  }).join('');
}

// `text` keeps the original single-line form, which tests also use to inject raw operators.
// `pageItems` lists positioned items per page: [[{ text, x, y, size }], ...].
export function syntheticPdf({ text = 'Hemoglobin: 13.5 g/dL', pages = 1, bytes, pageItems } = {}) {
  const pageCount = pageItems ? pageItems.length : pages;
  const pageIds = Array.from({ length: pageCount }, (_, index) => 4 + 2 * index);
  const mediaBox = pageItems ? '[0 0 600 800]' : '[0 0 200 100]';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pageCount} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`,
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${pageItems ? ` /Encoding ${fontEncoding}` : ''} >>`,
  ];
  pageIds.forEach((id, index) => {
    const stream = pageItems
      ? pageItems[index].map(({ text: value, x, y, size = 10 }) =>
        `BT /F1 ${size} Tf 1 0 0 1 ${x} ${y} Tm <${encodeText(value)}> Tj ET`).join('\n')
      : text ? `BT /F1 12 Tf 10 50 Td (${text}) Tj ET` : '';
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox ${mediaBox} /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  });
  let body = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f '];
  objects.forEach((object, index) => {
    offsets.push(`${String(body.length).padStart(10, '0')} 00000 n `);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const trailer = `xref\n0 ${offsets.length}\n${offsets.join('\n')}\ntrailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${body.length}\n%%EOF\n`;
  return Buffer.from(body + trailer + ' '.repeat(bytes ? bytes - body.length - trailer.length : 0));
}

// Lays out table rows as separate cells at fixed column positions, one y per row.
export function tableItems(rows, { top = 760, step = 16, columns = [40, 70, 260, 330, 420] } = {}) {
  return rows.flatMap((cells, row) => cells.map((value, column) => value === '' ? null : {
    text: value, x: columns[column] ?? columns.at(-1) + 80 * (column - columns.length + 1), y: top - row * step,
  }).filter(Boolean));
}

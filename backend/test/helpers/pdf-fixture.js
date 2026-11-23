export function syntheticPdf({ text = 'Hemoglobin: 13.5 g/dL', pages = 1, bytes } = {}) {
  const pageIds = Array.from({ length: pages }, (_, index) => 4 + 2 * index);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  for (const id of pageIds) {
    const stream = text ? `BT /F1 12 Tf 10 50 Td (${text}) Tj ET` : '';
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /Font << /F1 3 0 R >> >> /Contents ${id + 1} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    );
  }
  let body = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f '];
  objects.forEach((object, index) => {
    offsets.push(`${String(body.length).padStart(10, '0')} 00000 n `);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const trailer = `xref\n0 ${offsets.length}\n${offsets.join('\n')}\ntrailer\n<< /Root 1 0 R /Size ${offsets.length} >>\nstartxref\n${body.length}\n%%EOF\n`;
  return Buffer.from(body + trailer + ' '.repeat(bytes ? bytes - body.length - trailer.length : 0));
}

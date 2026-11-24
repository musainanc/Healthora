export const maxPdfBytes = 5 * 1024 * 1024;
const signature = "%PDF-";

export class PdfSelectionError extends Error {
  constructor(code) {
    super(code);
    this.name = "PdfSelectionError";
    this.code = code;
  }
}

function readBytes(blob) {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// Checks a chosen file before upload: a .pdf name, the %PDF- signature and the 5 MiB limit.
// The browser's MIME type is ignored because some systems send none. The returned blob is
// always typed application/pdf, which the server requires.
export async function preparePdf(file) {
  if (!file || !/\.pdf$/i.test(file.name ?? "")) throw new PdfSelectionError("PDF_NOT_PDF");
  if (file.size > maxPdfBytes) throw new PdfSelectionError("PDF_TOO_LARGE");
  let header;
  try {
    header = new Uint8Array(await readBytes(file.slice(0, signature.length)));
  } catch {
    throw new PdfSelectionError("PDF_NOT_PDF");
  }
  if (String.fromCharCode(...header) !== signature) throw new PdfSelectionError("PDF_NOT_PDF");
  return new Blob([file], { type: "application/pdf" });
}

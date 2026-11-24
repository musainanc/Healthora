import Busboy from 'busboy';
import { ApiError } from './errors.js';

export const maxPdfBytes = 5 * 1024 * 1024;
const signature = Buffer.from('%PDF-');
const maxMultipartBytes = maxPdfBytes + 64 * 1024;
const invalidForm = () => new ApiError(422, 'VALIDATION_ERROR', 'Send exactly one PDF in the file field.');
const maxFieldBytes = 16 * 1024;
const invalidType = () => new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Upload an application/pdf file using multipart/form-data.');
const tooLarge = () => new ApiError(413, 'PAYLOAD_TOO_LARGE', 'The PDF exceeds the 5 MiB size limit.');

// Reads one PDF in the file part and the named text fields. Resolves { pdf, fields }.
export function readPdfUpload(req, { fields: allowedFields = [] } = {}) {
  if (!req.is('multipart/form-data')) throw invalidType();
  if (Number(req.get('Content-Length')) > maxMultipartBytes) throw tooLarge();
  let parser;
  try {
    parser = Busboy({
      headers: req.headers,
      limits: {
        fileSize: maxPdfBytes + 1, files: 1, fields: allowedFields.length, parts: allowedFields.length + 2,
        fieldSize: maxFieldBytes,
      },
    });
  } catch {
    throw invalidForm();
  }
  return new Promise((resolve, reject) => {
    let chunks = [];
    const values = {};
    let bytesReceived = 0;
    let fileReceived = false;
    let settled = false;

    function finish(error) {
      if (settled) return;
      settled = true;
      req.unpipe(parser);
      req.off('data', countBytes);
      req.off('close', disconnected);
      if (error) {
        parser.destroy();
        req.resume();
      }
      const pdf = error ? null : Buffer.alloc(chunks.reduce((size, chunk) => size + chunk.length, 0));
      let offset = 0;
      for (const chunk of chunks) {
        if (pdf) offset += chunk.copy(pdf, offset);
        chunk.fill(0);
      }
      chunks = [];
      if (error) return reject(error);
      if (!pdf.subarray(0, signature.length).equals(signature)) {
        pdf.fill(0);
        return reject(invalidType());
      }
      resolve({ pdf, fields: values });
    }

    function countBytes(chunk) {
      bytesReceived += chunk.length;
      if (bytesReceived > maxMultipartBytes) finish(tooLarge());
    }

    function disconnected() {
      if (!req.complete) finish(invalidForm());
    }

    parser.on('file', (field, stream, { mimeType }) => {
      stream.on('error', () => finish(invalidForm()));
      stream.on('limit', () => queueMicrotask(() => finish(tooLarge())));
      if (field !== 'file' || mimeType !== 'application/pdf') {
        const error = field !== 'file' ? invalidForm() : invalidType();
        queueMicrotask(() => finish(error));
        stream.resume();
        return;
      }
      fileReceived = true;
      stream.on('data', (chunk) => {
        if (!settled) chunks.push(chunk);
      });
    });
    parser.on('field', (name, value, { valueTruncated }) => {
      if (!allowedFields.includes(name) || Object.hasOwn(values, name) || valueTruncated) {
        queueMicrotask(() => finish(invalidForm()));
        return;
      }
      values[name] = value;
    });
    parser.on('filesLimit', () => queueMicrotask(() => finish(invalidForm())));
    parser.on('fieldsLimit', () => queueMicrotask(() => finish(invalidForm())));
    parser.on('partsLimit', () => queueMicrotask(() => finish(invalidForm())));
    parser.once('error', () => finish(invalidForm()));
    parser.once('close', () => finish(fileReceived ? null : invalidForm()));
    req.once('close', disconnected);
    req.on('data', countBytes);
    req.pipe(parser);
  });
}

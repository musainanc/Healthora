import module from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';

// PDF.js loads the optional @napi-rs/canvas native addon on import, only to polyfill rendering
// APIs. Text extraction never uses it. Loading and unloading a native addon in every short-lived
// worker crashed the server process under load (0xC0000005 on Windows), so it is blocked here and
// PDF.js falls back as it does when the package is absent. registerHooks needs Node 22.15 or later.
module.registerHooks?.({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@napi-rs/canvas' || specifier.startsWith('@napi-rs/canvas/')) {
      throw Object.assign(new Error('Native canvas is not used for text extraction.'), { code: 'MODULE_NOT_FOUND' });
    }
    return nextResolve(specifier, context);
  },
});
// PDF.js builds one DOMMatrix when it loads. Only canvas rendering uses its methods, and this
// worker never renders, so a constructor without methods is enough.
globalThis.DOMMatrix ??= class DOMMatrix {};

// Only recognised catalog tests leave this worker, each with its value, unit, the lab's printed
// reference range and H/L flag. Other row text, names, identifiers and dates stay here, except
// masked rows when optional AI row matching is enabled. The caller terminates the worker.
const { pdf, collectRows = false } = workerData;
try {
  const { extractLabReport } = await import('./pdf-extract.js');
  parentPort.postMessage(await extractLabReport(pdf, { collectRows }));
} catch {
  if (pdf.byteLength) pdf.fill(0);
  parentPort.postMessage({ reason: 'unreadable' });
}

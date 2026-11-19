import { performance } from 'node:perf_hooks';

export function logRequest(_req, res, next) {
  const startedAt = performance.now();
  res.once('finish', () => {
    console.info(JSON.stringify({
      event: 'http_request',
      status: res.statusCode,
      durationMs: Math.round(performance.now() - startedAt),
    }));
  });
  next();
}

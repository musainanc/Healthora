import { ApiError } from '../middleware/errors.js';
import { isDatabaseReady } from '../services/readiness.service.js';

export function health(_req, res) {
  res.set('Cache-Control', 'no-store').json({ status: 'ok' });
}

export async function ready(req, res) {
  res.set('Cache-Control', 'no-store');
  if (!(await isDatabaseReady(req.app.locals.pool))) {
    throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'Database is unavailable.');
  }
  res.json({ status: 'ready' });
}

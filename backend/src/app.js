import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { handleError, notFound } from './middleware/errors.js';
import { logRequest } from './middleware/request-logger.js';
import { healthRoutes } from './routes/health.routes.js';

export function createApp({ allowedOrigins, pool }) {
  const app = express();
  app.locals.pool = pool;
  app.disable('x-powered-by');
  app.use(logRequest);
  app.use(helmet());
  app.use('/api/v1', cors({ origin: allowedOrigins }));
  app.use('/api/v1', express.json({ limit: '100kb' }), healthRoutes);
  app.use(notFound);
  app.use(handleError);
  return app;
}

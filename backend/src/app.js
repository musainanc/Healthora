import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createAiRateLimit } from './middleware/ai-rate-limit.js';
import { handleError, notFound } from './middleware/errors.js';
import { logRequest } from './middleware/request-logger.js';
import { createAuthRoutes } from './routes/auth.routes.js';
import { createCalendarRoutes } from './routes/calendar.routes.js';
import { createChatRoutes } from './routes/chat.routes.js';
import { createCheckInRoutes } from './routes/check-ins.routes.js';
import { createDashboardRoutes } from './routes/dashboard.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { createPdfInsightsRoutes } from './routes/pdf-insights.routes.js';
import { createPlanRoutes } from './routes/plans.routes.js';
import { createProfileWeightRoutes } from './routes/profile-weights.routes.js';

export function createApp({
  allowedOrigins, pool, verifyIdToken, generateReply, planProposals, explainPdf,
  aiRateLimit = createAiRateLimit(),
}) {
  const app = express();
  const jsonOptions = { limit: '100kb' };
  const parseJson = express.json(jsonOptions);
  const parseJsonValue = express.json({ ...jsonOptions, strict: false });
  app.locals.pool = pool;
  app.locals.aiRateLimit = aiRateLimit;
  app.disable('x-powered-by');
  app.use(logRequest);
  app.use(helmet());
  app.use('/api/v1', cors({ origin: allowedOrigins, exposedHeaders: ['Retry-After'] }));
  app.use('/api/v1', createAuthRoutes(verifyIdToken, parseJson));
  app.use('/api/v1', createProfileWeightRoutes(verifyIdToken, parseJsonValue));
  app.use('/api/v1', createDashboardRoutes(verifyIdToken));
  app.use('/api/v1', createChatRoutes(verifyIdToken, parseJsonValue, generateReply));
  app.use('/api/v1', createPdfInsightsRoutes(verifyIdToken, explainPdf));
  app.use('/api/v1', createPlanRoutes(verifyIdToken, planProposals));
  app.use('/api/v1', createCalendarRoutes(verifyIdToken));
  app.use('/api/v1', createCheckInRoutes(verifyIdToken, parseJsonValue));
  app.use('/api/v1', parseJson, healthRoutes);
  app.use(notFound);
  app.use(handleError);
  return app;
}

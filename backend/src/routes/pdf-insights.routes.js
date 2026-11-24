import { Router } from 'express';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { readPdfUpload } from '../middleware/pdf-upload.js';
import { appendPdfExplanation, ownsConversation } from '../repositories/chat.repository.js';
import { explainPdfUpload } from '../services/pdf-insights.service.js';
import { readConversationId } from '../validation/chat.js';

export const pdfInsightsPaths = ['/ai/conversations/:id/pdf-insights', '/conversations/:id/pdf-insights'];

export function createPdfInsightsRoutes(verifyIdToken, explainPdf) {
  const routes = Router();
  // The canonical path sits beside the other chat endpoints. The G26 path stays as an alias.
  routes.post(pdfInsightsPaths, authenticateFirebase(verifyIdToken), requireAppUser,
    async (req, res, next) => {
      const id = readConversationId(req.params.id);
      const { id: userId } = req.appUser;
      const { pool } = req.app.locals;
      if (!(await ownsConversation(pool, userId, id))) return notFound(req, res, next);
      if (!explainPdf) throw new ApiError(503, 'PDF_INSIGHTS_UNAVAILABLE', 'PDF explanations are temporarily unavailable.');

      const pdf = await readPdfUpload(req);
      const locale = req.acceptsLanguages('en', 'tr') === 'tr' ? 'tr' : 'en';
      const content = await explainPdfUpload(pdf, locale, explainPdf);
      const assistantMessage = await appendPdfExplanation(pool, userId, id, content);
      if (!assistantMessage) return notFound(req, res, next);
      res.status(201).json({ assistantMessage });
    });
  return routes;
}

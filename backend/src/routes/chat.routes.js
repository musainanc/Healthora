import { Router } from 'express';
import { createAiRateLimit, enforceAiRateLimit } from '../middleware/ai-rate-limit.js';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import { readPdfUpload } from '../middleware/pdf-upload.js';
import { requireJson } from '../middleware/require-json.js';
import {
  createConversation, deleteConversation, listConversations, listMessages, ownsConversation, renameConversation,
} from '../repositories/chat.repository.js';
import { sendChatTurn } from '../services/chat.service.js';
import { readConversation, readConversationId, readHistoryQuery, readTurn } from '../validation/chat.js';

const turnFields = ['content', 'requestId', 'locale'];

function sendTurn(res, turn) {
  const { status, userMessage, assistantMessage, planRevision } = turn;
  res.status(status).json({ userMessage, assistantMessage, ...(planRevision && { planRevision }) });
}

export function createChatRoutes(verifyIdToken, parseJson, generateReply, readPdf) {
  const routes = Router();
  const limit = createAiRateLimit();
  const owned = [authenticateFirebase(verifyIdToken), requireAppUser];
  const write = [...owned, requireJson, parseJson];

  routes.post('/ai/conversations', write, async (req, res) => {
    const title = readConversation(req.body);
    const conversation = await createConversation(req.app.locals.pool, req.appUser.id, title);
    res.status(201).json({ conversation });
  });
  routes.get('/ai/conversations', owned, async (req, res) => {
    const conversations = await listConversations(req.app.locals.pool, req.appUser.id);
    res.json({ conversations });
  });
  routes.patch('/ai/conversations/:id', write, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const title = readConversation(req.body);
    const conversation = await renameConversation(req.app.locals.pool, req.appUser.id, id, title);
    if (!conversation) return notFound(req, res, next);
    res.json({ conversation });
  });
  routes.delete('/ai/conversations/:id', owned, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const deleted = await deleteConversation(req.app.locals.pool, req.appUser.id, id);
    if (!deleted) return notFound(req, res, next);
    res.json(deleted);
  });
  routes.get('/ai/conversations/:id/messages', owned, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const page = await listMessages(req.app.locals.pool, req.appUser.id, id, readHistoryQuery(req.query));
    if (!page) return notFound(req, res, next);
    res.json(page);
  });
  // A message with an attached lab PDF arrives as multipart/form-data. Ownership is checked before
  // the upload is parsed. The PDF is read in memory and its results and report rows go to this
  // turn's reply. The file is never stored; the assistant's interpretation is saved as its reply.
  routes.post('/ai/conversations/:id/messages', (req, _res, next) => {
    next(req.is('multipart/form-data') ? undefined : 'route');
  }, owned, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const { pool } = req.app.locals;
    if (!(await ownsConversation(pool, req.appUser.id, id))) return notFound(req, res, next);
    if (!generateReply) throw new ApiError(503, 'CHAT_UNAVAILABLE', 'Chat replies are temporarily unavailable.');
    if (!readPdf) throw new ApiError(503, 'PDF_INSIGHTS_UNAVAILABLE', 'PDF analysis is disabled on this server.');
    enforceAiRateLimit(limit, 'pdf', req.appUser.id, res);
    const { pdf, fields } = await readPdfUpload(req, { fields: turnFields });
    let input;
    try {
      input = readTurn(fields);
    } catch (error) {
      pdf.fill(0);
      throw error;
    }
    // A reader returns the recognised tests, or { results, report } with the report rows as well.
    const read = await readPdf(pdf, input.locale);
    const labResults = Array.isArray(read) ? read : read?.results ?? [];
    const labReport = Array.isArray(read) ? undefined : read?.report;
    const turn = await sendChatTurn(pool, req.appUser.id, id, input, generateReply, { labResults, labReport });
    if (!turn) return notFound(req, res, next);
    sendTurn(res, turn);
  });
  routes.post('/ai/conversations/:id/messages', write, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const turn = await sendChatTurn(req.app.locals.pool, req.appUser.id, id, readTurn(req.body), generateReply, {
      beforeGenerate: () => enforceAiRateLimit(limit, 'chat', req.appUser.id, res),
    });
    if (!turn) return notFound(req, res, next);
    sendTurn(res, turn);
  });

  return routes;
}

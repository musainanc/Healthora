import { Router } from 'express';
import { enforceAiRateLimit } from '../middleware/ai-rate-limit.js';
import { authenticateFirebase, requireAppUser } from '../middleware/auth.js';
import { ApiError, notFound } from '../middleware/errors.js';
import {
  createConversation, deleteConversation, listConversations, listMessages,
} from '../repositories/chat.repository.js';
import { sendChatTurn } from '../services/chat.service.js';
import { readConversation, readConversationId, readHistoryQuery, readTurn } from '../validation/chat.js';

function requireJson(req, _res, next) {
  const mediaType = req.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.');
  }
  next();
}

export function createChatRoutes(verifyIdToken, parseJson, generateReply) {
  const routes = Router();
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
  routes.post('/ai/conversations/:id/messages', write, async (req, res, next) => {
    const id = readConversationId(req.params.id);
    const turn = await sendChatTurn(
      req.app.locals.pool, req.appUser.id, id, readTurn(req.body), generateReply,
      () => enforceAiRateLimit(req, res, 'chat'),
    );
    if (!turn) return notFound(req, res, next);
    const { status, userMessage, assistantMessage } = turn;
    res.status(status).json({ userMessage, assistantMessage });
  });

  return routes;
}

import { ApiError } from '../middleware/errors.js';
import { finishTurn, ownsConversation, reserveTurn } from '../repositories/chat.repository.js';
import { findDietaryPreferences } from '../repositories/profile-weights.repository.js';
import { readPlanChangeRequest } from './gemini-chat.service.js';
import { renderLabChatOutput } from './lab-chat-output.js';

export async function sendChatTurn(pool, userId, id, input, generateReply, { labResults, labReport, beforeGenerate } = {}) {
  // A lab turn has recognised tests, report rows, or both.
  const labTurn = Boolean(labResults?.length || labReport?.text);
  const results = labResults ?? [];
  if (!generateReply) {
    if (!(await ownsConversation(pool, userId, id))) return null;
    throw new ApiError(503, 'CHAT_UNAVAILABLE', 'Chat replies are temporarily unavailable.');
  }

  const turn = await reserveTurn(pool, userId, id, input, beforeGenerate);
  if (!turn) return null;
  const { kind, userMessage, assistantMessage } = turn;
  if (kind === 'replay') {
    return { status: assistantMessage.status === 'pending' ? 202 : 200, userMessage, assistantMessage };
  }

  let reply;
  let failure;
  try {
    // Lab turns read the caller's dietary preferences so that server-owned food options fit them.
    const [generated, dietaryPreferences] = await Promise.all([
      generateReply({
        userId,
        conversationId: id,
        requestId: input.requestId,
        content: input.content,
        sequenceNumber: userMessage.sequenceNumber,
        locale: input.locale,
        ...(labTurn && { labResults: results }),
        ...(labTurn && labReport?.text && { labReport }),
      }),
      labTurn ? findDietaryPreferences(pool, userId) : null,
    ]);
    reply = typeof generated === 'string' ? { content: generated, sourceReferences: [] } : generated;
    const content = reply?.content;
    if (typeof content !== 'string' || !content.isWellFormed() || content.includes('\0') || !content.trim() ||
        !Array.isArray(reply.sourceReferences)) {
      throw new Error('Invalid reply');
    }
    if (labTurn) {
      reply = renderLabChatOutput(reply, results, input.locale, { dietaryPreferences, message: input.content });
    }
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || (error instanceof ApiError && error.status === 504);
    if (timedOut) failure = new ApiError(504, 'AI_TIMEOUT', 'The assistant did not respond in time.');
    else if (error?.code === 'AI_RATE_LIMITED') {
      failure = new ApiError(429, 'AI_RATE_LIMITED', 'The AI service usage limit was reached. Try again later.');
    }
    else failure = new ApiError(502, 'AI_UPSTREAM_FAILED', 'The assistant could not complete the reply.');
  }
  const assistant = await finishTurn(pool, userId, id, assistantMessage.id, {
    status: failure ? 'failed' : 'completed',
    content: failure ? '' : reply.content.trim(),
    sourceReferences: failure ? null : reply.sourceReferences,
  });
  if (!assistant) return null;
  if (failure) throw failure;
  // The hand-off is transient: the user starts the reviewed plan proposal from the client.
  const changeRequest = readPlanChangeRequest(reply.planChangeRequest);
  return {
    status: kind === 'new' ? 201 : 200, userMessage, assistantMessage: assistant,
    ...(changeRequest && { planRevision: { changeRequest } }),
  };
}

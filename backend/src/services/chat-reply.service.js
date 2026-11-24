import { ApiError } from '../middleware/errors.js';
import { nutritionTopics } from './nutrition-retrieval.service.js';

export function citedSources(excerptIds, excerpts) {
  const catalog = new Map(excerpts.map(({ id, title, url }) => [id, { title, url }]));
  const urls = new Set();
  const sources = [];
  for (const id of excerptIds) {
    const source = catalog.get(id);
    if (!source || urls.has(source.url)) continue;
    urls.add(source.url);
    sources.push(source);
  }
  return sources;
}

export function createChatReply({ generate, retrieve, loadContext, deadlineMs = 40_000, now = () => performance.now() }) {
  return async (turn) => {
    const topics = nutritionTopics(turn.content);
    const { history, wellnessContext } = await loadContext(turn, topics);
    const controller = new AbortController();
    const timeoutError = new ApiError(504, 'AI_TIMEOUT', 'The assistant did not respond in time.');
    const expiresAt = now() + deadlineMs;
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort(timeoutError);
        reject(timeoutError);
      }, deadlineMs);
    });
    const { signal } = controller;
    const checkDeadline = () => {
      if (now() >= expiresAt) controller.abort(timeoutError);
      signal.throwIfAborted();
    };
    try {
      return await Promise.race([deadline, (async () => {
        const excerpts = topics.length ? await retrieve(topics, signal) : [];
        checkDeadline();
        const { content, excerptIds, planChangeRequest } = await generate({
          message: turn.content, locale: turn.locale ?? 'tr', history, wellnessContext, signal,
          approvedExcerpts: excerpts.map(({ id, text }) => ({ id, text })),
        });
        checkDeadline();
        const reply = { content, sourceReferences: citedSources(excerptIds, excerpts) };
        if (planChangeRequest) reply.planChangeRequest = planChangeRequest;
        return reply;
      })()]);
    } finally {
      clearTimeout(timer);
    }
  };
}

import { ApiError } from '../middleware/errors.js';
import { labDisclaimers } from './gemini-chat.service.js';
import { nutritionTopics } from './nutrition-retrieval.service.js';

// Replies about lab results always end with the short disclaimer in the reply locale.
export function withLabDisclaimer(content, locale) {
  const disclaimer = labDisclaimers[locale] ?? labDisclaimers.en;
  const text = content.trim();
  if (text.endsWith(disclaimer)) return text;
  const body = text.replaceAll(disclaimer, '').trim();
  return body ? `${body}\n\n${disclaimer}` : disclaimer;
}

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

// The deadline leaves room for the reasoning the chat model does before it answers.
export function createChatReply({ generate, retrieve, loadContext, deadlineMs = 60_000, now = () => performance.now() }) {
  return async (turn) => {
    const topics = nutritionTopics(turn.content);
    const { history, wellnessContext, labSummary } = await loadContext(turn, topics);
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
        const locale = turn.locale ?? 'tr';
        const labReport = turn.labReport?.text ? turn.labReport : undefined;
        const labResults = turn.labResults?.length || labReport ? turn.labResults ?? [] : undefined;
        const { content, excerptIds, planChangeRequest, declined } = await generate({
          message: turn.content, locale, history, wellnessContext, signal,
          approvedExcerpts: excerpts.map(({ id, text }) => ({ id, text })),
          ...(labResults && { labResults }),
          ...(labReport && { labReport }),
          ...(!labResults && typeof labSummary === 'string' && labSummary && { earlierLabSummary: labSummary }),
        });
        checkDeadline();
        const reply = {
          content: labResults ? withLabDisclaimer(content, locale) : content,
          sourceReferences: citedSources(excerptIds, excerpts),
        };
        if (planChangeRequest) reply.planChangeRequest = planChangeRequest;
        if (declined === true) reply.declined = true;
        return reply;
      })()]);
    } finally {
      clearTimeout(timer);
    }
  };
}

import { readFile } from 'node:fs/promises';
import { createChatContextLoader } from '../services/chat-context.service.js';
import { createChatReply } from '../services/chat-reply.service.js';
import { createGeminiChatAdapter, createGeminiStructuredGenerator } from '../services/gemini-chat.service.js';
import { createGeminiPlanAdapter } from '../services/plan-proposal.service.js';
import { createNutritionRetriever } from '../services/nutrition-retrieval.service.js';

// The project uses a paid Tier 1 key, so answer quality comes first: the newest stable Flash model
// leads, the previous Flash generation follows, and Flash-Lite is only the last resort when both
// are overloaded. gemini-3.5-flash is deprecated and now routes to gemini-3.6-flash (2026-11-28).
const defaultModel = 'gemini-3.8-flash';
const defaultFallbackModels = 'gemini-3.6-flash,gemini-3.5-flash-lite';
const validModel = /^[a-z0-9][a-z0-9.-]*$/i;

export function readGeminiSettings(env) {
  const apiKey = env.GEMINI_API_KEY?.trim();
  const model = env.GEMINI_MODEL?.trim() || defaultModel;
  const fallbacks = (env.GEMINI_FALLBACK_MODELS ?? defaultFallbackModels).split(',')
    .map((name) => name.trim()).filter((name) => validModel.test(name));
  const models = [...new Set([model, ...fallbacks])];
  return { apiKey, model, models, usable: Boolean(apiKey) && validModel.test(model) };
}

// The approved corpus only adds citations. Without it, replies use no excerpts, as for an empty search.
async function loadRetriever(env, event) {
  const corpusPath = env.G15_NUTRITION_CORPUS_FILE?.trim();
  if (!corpusPath) return undefined;
  try {
    return createNutritionRetriever(JSON.parse(await readFile(corpusPath, 'utf8')));
  } catch {
    console.warn(JSON.stringify({ event }));
    return undefined;
  }
}

export async function configureChatReply(pool, env = process.env) {
  const { apiKey, models, usable } = readGeminiSettings(env);
  if (!usable) {
    if (apiKey || env.G15_NUTRITION_CORPUS_FILE?.trim()) {
      console.warn(JSON.stringify({ event: 'chat_configuration_unavailable' }));
    }
    return undefined;
  }
  const retrieve = await loadRetriever(env, 'chat_corpus_unavailable') ?? (() => []);
  return createChatReply({
    // Thinking makes a good reply take longer, so a parallel attempt on the next model starts only
    // when the first one is clearly stuck.
    generate: createGeminiChatAdapter({ apiKey, models, hedgeMs: 15_000 }),
    retrieve,
    loadContext: createChatContextLoader(pool),
  });
}

export async function configurePlanProposals(env = process.env) {
  const { apiKey, models, usable } = readGeminiSettings(env);
  if (!usable) return undefined;
  const retrieve = await loadRetriever(env, 'plan_proposal_corpus_unavailable');
  // Plan chunks are larger, so a parallel attempt starts only after a long wait. Low thinking lets
  // the model check portion sizes and add up each day's energy before it answers.
  const generator = createGeminiStructuredGenerator({ apiKey, models, hedgeMs: 40_000, thinkingLevel: 'low' });
  return { generate: createGeminiPlanAdapter(generator), retrieve };
}

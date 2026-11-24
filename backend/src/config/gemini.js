import { readFile } from 'node:fs/promises';
import { createChatContextLoader } from '../services/chat-context.service.js';
import { createChatReply } from '../services/chat-reply.service.js';
import { createGeminiChatAdapter, createGeminiStructuredGenerator } from '../services/gemini-chat.service.js';
import { createGeminiPlanAdapter } from '../services/plan-proposal.service.js';
import { createNutritionRetriever } from '../services/nutrition-retrieval.service.js';

const defaultModel = 'gemini-3.5-flash-lite';
// Measured on 2026-11-24: the lite models often return 503 within a second under load, while
// gemini-3.5-flash answered every probe but more slowly. Fast failures are tried first.
const defaultFallbackModels = 'gemini-3.1-flash-lite,gemini-3.5-flash';
const validModel = /^[a-z0-9][a-z0-9.-]*$/i;

function readSettings(env) {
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
  const { apiKey, models, usable } = readSettings(env);
  if (!usable) {
    if (apiKey || env.G15_NUTRITION_CORPUS_FILE?.trim()) {
      console.warn(JSON.stringify({ event: 'chat_configuration_unavailable' }));
    }
    return undefined;
  }
  const retrieve = await loadRetriever(env, 'chat_corpus_unavailable') ?? (() => []);
  return createChatReply({
    // A slow chat attempt starts the next model in parallel so the reply is not stuck in one queue.
    generate: createGeminiChatAdapter({ apiKey, models, hedgeMs: 6000 }),
    retrieve,
    loadContext: createChatContextLoader(pool),
  });
}

export async function configurePlanProposals(env = process.env) {
  const { apiKey, models, usable } = readSettings(env);
  if (!usable) return undefined;
  const retrieve = await loadRetriever(env, 'plan_proposal_corpus_unavailable');
  // Plan chunks are larger, so a parallel attempt starts only after a long wait.
  const generator = createGeminiStructuredGenerator({ apiKey, models, hedgeMs: 30_000 });
  return { generate: createGeminiPlanAdapter(generator), retrieve };
}

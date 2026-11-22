import { readFile } from 'node:fs/promises';
import { createChatContextLoader } from '../services/chat-context.service.js';
import { createChatReply } from '../services/chat-reply.service.js';
import { createGeminiChatAdapter } from '../services/gemini-chat.service.js';
import { createNutritionRetriever } from '../services/nutrition-retrieval.service.js';

export async function configureChatReply(pool, env = process.env) {
  const apiKey = env.GEMINI_API_KEY?.trim();
  const corpusPath = env.G15_NUTRITION_CORPUS_FILE?.trim();
  const model = env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  if (!apiKey && !corpusPath) return undefined;

  try {
    if (!apiKey || !corpusPath || !/^[a-z0-9][a-z0-9.-]*$/i.test(model)) throw new Error('Incomplete chat configuration');
    const retrieve = createNutritionRetriever(JSON.parse(await readFile(corpusPath, 'utf8')));
    return createChatReply({
      generate: createGeminiChatAdapter({ apiKey, model }),
      retrieve,
      loadContext: createChatContextLoader(pool),
    });
  } catch {
    console.warn(JSON.stringify({ event: 'chat_configuration_unavailable' }));
    return undefined;
  }
}

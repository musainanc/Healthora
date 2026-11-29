import { withLabDisclaimer } from './chat-reply.service.js';
import { readPlanChangeRequest } from './gemini-chat.service.js';
import { labFoodGroups, readLabDiet } from './lab-food-options.js';

const text = {
  en: {
    intro: 'I read your lab report. Here are some food ideas that can support your eating habits',
    general: {
      default: 'For balanced eating, build each meal around vegetables, a protein source such as legumes, eggs, fish or chicken, and whole grains, and keep sugary drinks and fried foods occasional.',
      vegetarian: 'For balanced eating, build each meal around vegetables, a protein source such as legumes, eggs or yogurt, and whole grains, and keep sugary drinks and fried foods occasional.',
      vegan: 'For balanced eating, build each meal around vegetables, a protein source such as lentils, chickpeas or beans, and whole grains, and keep sugary drinks and fried foods occasional.',
    },
    handoff: 'If compatible with the request, dietary restrictions, and allergies, consider these foods',
  },
  tr: {
    intro: 'Tahlil raporunu okudum. Beslenmeni destekleyebilecek bazı yiyecek önerileri',
    general: {
      default: 'Dengeli beslenmek için her öğünü sebze, baklagil, yumurta, balık veya tavuk gibi bir protein kaynağı ve tam tahıllar etrafında kur; şekerli içecekleri ve kızartmaları ara sıraya bırak.',
      vegetarian: 'Dengeli beslenmek için her öğünü sebze, baklagil, yumurta veya yoğurt gibi bir protein kaynağı ve tam tahıllar etrafında kur; şekerli içecekleri ve kızartmaları ara sıraya bırak.',
      vegan: 'Dengeli beslenmek için her öğünü sebze, mercimek, nohut veya fasulye gibi bir protein kaynağı ve tam tahıllar etrafında kur; şekerli içecekleri ve kızartmaları ara sıraya bırak.',
    },
    handoff: 'Talebe, beslenme kısıtlarına ve alerjilere uygunsa bu yiyecekleri değerlendir',
  },
};

// The plan generator gets food instructions, not lab values. Small whole numbers are skipped
// because they are common in portions ("2 eggs") and rarely identify a result.
function echoesLabValue(content, labResults) {
  const values = new Set(labResults.flatMap(({ value, referenceLow, referenceHigh }) => [value, referenceLow, referenceHigh])
    .filter((value) => typeof value === 'number' && Number.isFinite(value) && !(Number.isInteger(value) && value < 10)));
  if (!values.size) return false;
  const numbers = content.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return numbers.some((number) => values.has(Number(number.replace(',', '.'))));
}

// A server-owned reply used only when the model declines or returns nothing. It suggests foods.
function fallbackContent(foods, labels, diet) {
  const general = labels.general[diet] ?? labels.general.default;
  return foods.length ? `${labels.intro}: ${foods.join('; ')}.\n\n${general}` : general;
}

// The profile's dietary preferences, and a vegetarian or vegan request in the user's message or the
// plan instruction, remove foods that do not fit before any are offered.
export function renderLabChatOutput(reply, labResults, locale, { dietaryPreferences, message } = {}) {
  const language = locale === 'en' ? 'en' : 'tr';
  const labels = text[language];
  const content = typeof reply.content === 'string' ? reply.content.trim() : '';
  // The model's interpretation, values included, is the reply.
  const usable = reply.declined !== true && Boolean(content);
  const request = usable ? readPlanChangeRequest(reply.planChangeRequest) : undefined;
  const diet = readLabDiet(dietaryPreferences, message, request);
  const foods = labFoodGroups(labResults, language, diet);
  let planChangeRequest;
  if (request && !echoesLabValue(request, labResults)) {
    planChangeRequest = request;
    // Food groups are added in order while the instruction stays within the plan request limit.
    for (let count = foods.length; count > 0; count -= 1) {
      const withOptions = readPlanChangeRequest(`${request}\n\n${labels.handoff}: ${foods.slice(0, count).join('; ')}.`);
      if (withOptions) {
        planChangeRequest = withOptions;
        break;
      }
    }
  }
  return {
    content: withLabDisclaimer(usable ? content : fallbackContent(foods, labels, diet.diet), language),
    sourceReferences: usable && Array.isArray(reply.sourceReferences) ? reply.sourceReferences : [],
    ...(planChangeRequest && { planChangeRequest }),
  };
}

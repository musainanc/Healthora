import { withLabDisclaimer } from './chat-reply.service.js';
import { readPlanChangeRequest } from './gemini-chat.service.js';
import { pdfAnalyteCatalog } from './pdf-analytes.js';

const text = {
  en: {
    intro: 'I read your lab report. Here are some food ideas that can support your eating habits',
    general: 'For balanced eating, build each meal around vegetables, a protein source such as legumes, eggs, fish or chicken, and whole grains, and keep sugary drinks and fried foods occasional.',
    handoff: 'If compatible with the request, dietary restrictions, and allergies, consider these foods',
  },
  tr: {
    intro: 'Tahlil raporunu okudum. Beslenmeni destekleyebilecek bazı yiyecek önerileri',
    general: 'Dengeli beslenmek için her öğünü sebze, baklagil, yumurta, balık veya tavuk gibi bir protein kaynağı ve tam tahıllar etrafında kur; şekerli içecekleri ve kızartmaları ara sıraya bırak.',
    handoff: 'Talebe, beslenme kısıtlarına ve alerjilere uygunsa bu yiyecekleri değerlendir',
  },
};

// Ordinary foods only. A recognised low vitamin or mineral selects from this catalog.
const foodOptions = new Map([
  ['vitamin-c', { en: 'oranges, peppers or kiwi', tr: 'portakal, biber veya kivi' }],
  ['vitamin-d', { en: 'salmon, sardines or egg yolks', tr: 'somon, sardalya veya yumurta sarısı' }],
  ['vitamin-b12', { en: 'fish, eggs or yogurt', tr: 'balık, yumurta veya yoğurt' }],
  ['folate', { en: 'spinach, lentils or beans', tr: 'ıspanak, mercimek veya fasulye' }],
  ['iron', { en: 'lentils, chickpeas or red meat with a squeeze of lemon', tr: 'limonla birlikte mercimek, nohut veya kırmızı et' }],
  ['ferritin', { en: 'lentils, chickpeas or red meat with a squeeze of lemon', tr: 'limonla birlikte mercimek, nohut veya kırmızı et' }],
  ['magnesium', { en: 'beans, leafy greens or almonds', tr: 'fasulye, yeşil yapraklı sebzeler veya badem' }],
  ['calcium', { en: 'yogurt, milk or white cheese', tr: 'yoğurt, süt veya beyaz peynir' }],
  ['zinc', { en: 'beef, chickpeas or pumpkin seeds', tr: 'dana eti, nohut veya kabak çekirdeği' }],
]);

// Lab values stay out of stored replies. Small whole numbers are skipped because they are common
// in portions ("2 eggs") and rarely identify a result.
function echoesLabValue(content, labResults) {
  const values = new Set(labResults.flatMap(({ value, referenceLow, referenceHigh }) => [value, referenceLow, referenceHigh])
    .filter((value) => typeof value === 'number' && Number.isFinite(value) && !(Number.isInteger(value) && value < 10)));
  if (!values.size) return false;
  const numbers = content.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return numbers.some((number) => values.has(Number(number.replace(',', '.'))));
}

function foodsFor(labResults, language) {
  const foods = new Set();
  for (const { id, status } of labResults) {
    const test = pdfAnalyteCatalog.get(id);
    const options = test?.nutrient && status === 'low' ? foodOptions.get(id) : undefined;
    if (options) foods.add(options[language]);
  }
  return [...foods];
}

// A server-owned reply used when the model declines or repeats a lab value. It suggests foods
// and never lists the tests or their statuses.
function fallbackContent(foods, labels) {
  return foods.length ? `${labels.intro}: ${foods.join('; ')}.\n\n${labels.general}` : labels.general;
}

export function renderLabChatOutput(reply, labResults, locale) {
  const language = locale === 'en' ? 'en' : 'tr';
  const labels = text[language];
  const foods = foodsFor(labResults, language);
  const content = typeof reply.content === 'string' ? reply.content.trim() : '';
  const usable = reply.declined !== true && content && !echoesLabValue(content, labResults);
  let planChangeRequest;
  const request = usable ? readPlanChangeRequest(reply.planChangeRequest) : undefined;
  if (request && !echoesLabValue(request, labResults)) {
    const withOptions = foods.length ? readPlanChangeRequest(`${request}\n\n${labels.handoff}: ${foods.join('; ')}.`) : undefined;
    planChangeRequest = withOptions ?? request;
  }
  return {
    content: withLabDisclaimer(usable ? content : fallbackContent(foods, labels), language),
    sourceReferences: usable && Array.isArray(reply.sourceReferences) ? reply.sourceReferences : [],
    ...(planChangeRequest && { planChangeRequest }),
  };
}

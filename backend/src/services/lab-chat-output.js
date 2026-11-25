import { withLabDisclaimer } from './chat-reply.service.js';
import { chatRefusalText, readPlanChangeRequest } from './gemini-chat.service.js';
import { pdfAnalyteCatalog } from './pdf-analytes.js';

const text = {
  en: {
    intro: 'Recognised tests in the report',
    status: { low: 'below the lab range', high: 'above the lab range',
      in_range: 'within the lab range', unknown: 'range status unavailable' },
    advice: 'A qualified healthcare professional can explain your lab findings.',
    foods: 'Food options, if they suit your dietary needs',
    review: 'You can review a small plan adjustment before saving it.',
    shortenRequest: 'To open a preview, shorten your plan change request and send it again.',
    handoff: 'If compatible with the request, dietary restrictions, and allergies, consider these foods',
  },
  tr: {
    intro: 'Raporda okunan testler',
    status: { low: 'laboratuvar aralığının altında', high: 'laboratuvar aralığının üstünde',
      in_range: 'laboratuvar aralığında', unknown: 'aralık durumu belirsiz' },
    advice: 'Tahlil sonuçlarını yetkili bir sağlık uzmanı açıklayabilir.',
    foods: 'Beslenme ihtiyaçlarına uygunsa yiyecek seçenekleri',
    review: 'Küçük bir plan değişikliğini kaydetmeden önce inceleyebilirsin.',
    shortenRequest: 'Önizleme açmak için plan değişikliği isteğini kısaltıp yeniden gönder.',
    handoff: 'Talebe, beslenme kısıtlarına ve alerjilere uygunsa bu yiyecekleri değerlendir',
  },
};

// Ordinary foods only. The recognised test and its qualitative status select from this catalog.
const foodOptions = new Map([
  ['vitamin-c', { en: 'oranges or peppers', tr: 'portakal veya biber' }],
  ['vitamin-d', { en: 'salmon or egg yolks', tr: 'somon veya yumurta sarısı' }],
  ['vitamin-b12', { en: 'fish or eggs', tr: 'balık veya yumurta' }],
  ['folate', { en: 'spinach or beans', tr: 'ıspanak veya fasulye' }],
  ['iron', { en: 'lentils or beans', tr: 'mercimek veya fasulye' }],
  ['ferritin', { en: 'lentils or beans', tr: 'mercimek veya fasulye' }],
  ['magnesium', { en: 'beans or leafy greens', tr: 'fasulye veya yeşil yapraklı sebzeler' }],
  ['calcium', { en: 'yogurt or milk', tr: 'yoğurt veya süt' }],
  ['zinc', { en: 'beef or beans', tr: 'dana eti veya fasulye' }],
]);

export function renderLabChatOutput(reply, labResults, locale, userMessage) {
  const language = locale === 'en' ? 'en' : 'tr';
  const labels = text[language];
  let content = labels.advice;
  let planChangeRequest;
  if (reply.declined === true) {
    content = chatRefusalText(language);
  } else {
    const statuses = new Map();
    const foods = new Set();
    for (const { id, status } of labResults) {
      const test = pdfAnalyteCatalog.get(id);
      if (!test) continue;
      const statusLabel = Object.hasOwn(labels.status, status) ? labels.status[status] : labels.status.unknown;
      statuses.set(id, `${test.name}: ${statusLabel}.`);
      const options = test.nutrient && status === 'low' ? foodOptions.get(id) : undefined;
      if (options) foods.add(options[language]);
    }
    if (statuses.size) content = `${labels.intro}:\n\n${[...statuses.values()].join('\n')}\n\n${labels.advice}`;
    if (foods.size) {
      const choices = [...foods].join('; ');
      content += `\n\n${labels.foods}: ${choices}.`;
    }
    if (readPlanChangeRequest(reply.planChangeRequest)) {
      const request = readPlanChangeRequest(userMessage);
      if (request) {
        const withOptions = `${request}\n\n${labels.handoff}: ${[...foods].join('; ')}.`;
        planChangeRequest = (foods.size && readPlanChangeRequest(withOptions)) || request;
      }
      content += `\n\n${planChangeRequest ? labels.review : labels.shortenRequest}`;
    }
  }
  // Provider prose, source metadata and raw result fields never cross this persistence boundary.
  return {
    content: withLabDisclaimer(content, language), sourceReferences: [],
    ...(planChangeRequest && { planChangeRequest }),
  };
}

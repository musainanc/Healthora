import { withLabDisclaimer } from './chat-reply.service.js';
import { readPlanChangeRequest } from './gemini-chat.service.js';
import { normalizeText } from './pdf-reader.js';

const safeReply = {
  en: 'A qualified healthcare professional can explain your lab findings.',
  tr: 'Tahlil sonuçlarını yetkili bir sağlık uzmanı açıklayabilir.',
};

const numericAnalyteNames = /(?<![\p{L}\p{N}])(?:hba1c|a1c|b12|t3|t4)(?![\p{L}\p{N}])/giu;
const quantityWords = new Set((
  'zero two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen ' +
  'eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion ' +
  'sifir iki uc dort bes alti yedi sekiz dokuz yirmi otuz kirk elli altmis yetmis seksen doksan ' +
  'milyon milyar bucuk half quarter yuz yarim ceyrek'
).split(' '));
const contextDependentNumbers = new Set(['one', 'bir']);
const resultWords = new Set(['was', 'is', 'equals', 'degeri', 'sonuc', 'olcum']);
const measurementUnits = new Set((
  'g mg ng pg kg l dl iu miu u fl mol mmol umol micromol mcmol percent yuzde per ' +
  'gram grams milligram milligrams miligram microgram micrograms mikrogram nanogram nanograms ' +
  'picogram picograms pikogram kilogram kilograms liter liters litre litres deciliter deciliters ' +
  'decilitre decilitres desilitre mole moles millimole millimoles milimol mikromol unit units birim'
).split(' '));
const turkishUnitEnding = /(?:dir|dan|di|da|in|mis|lik|lar|ler|[ai])$/u;

function hasLabMeasurement(content, locale, labResults) {
  const prose = content.normalize('NFKC').replace(numericAnalyteNames, '');
  if (/\p{N}/u.test(prose)) return true;

  // Fold accents and normalize Turkish dotless i so the vocabulary matches either spelling.
  const folded = normalizeText(prose).replace(/\s*\/\s*/g, '/');
  const units = new Set(labResults.flatMap(({ unit }) => unit ? [normalizeText(unit)] : []));
  const tokens = folded.match(/[%\p{L}]+(?:\/[%\p{L}]+)?/gu) ?? [];
  if (tokens.some((token) => units.has(token))) return true;
  const words = folded.match(/\p{L}+/gu) ?? [];
  return words.some((word, index) => {
    if (quantityWords.has(word) || (locale === 'tr' && (word === 'on' || word === 'bin'))) return true;
    if (!contextDependentNumbers.has(word)) return false;
    // "One" and "bir" can also introduce ordinary qualitative phrases.
    const next = words[index + 1] ?? '';
    return !next || resultWords.has(words[index - 1]) ||
      measurementUnits.has(next) || measurementUnits.has(next.replace(turkishUnitEnding, ''));
  });
}

export function guardLabChatOutput(reply, labResults, locale) {
  if (hasLabMeasurement(reply.content, locale, labResults)) {
    return { content: withLabDisclaimer(locale === 'en' ? safeReply.en : safeReply.tr, locale), sourceReferences: [] };
  }
  const planChangeRequest = readPlanChangeRequest(reply.planChangeRequest);
  return {
    content: withLabDisclaimer(reply.content, locale),
    sourceReferences: reply.sourceReferences,
    ...(planChangeRequest && !hasLabMeasurement(planChangeRequest, locale, labResults) && { planChangeRequest }),
  };
}

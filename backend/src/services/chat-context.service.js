import { istanbulCalendarDate } from '../calendar-date.js';
import { findLatestLabReply, listActivePlanMeals, listReplyHistory, replyHistoryLimit } from '../repositories/chat.repository.js';
import { findProfile } from '../repositories/profile-weights.repository.js';
import { labDisclaimers } from './gemini-chat.service.js';
import { calculateHealthMetrics } from './health-metrics.service.js';
import { calculateNutritionTargets } from './nutrition-targets.service.js';
import { normalizeNutritionText } from './nutrition-retrieval.service.js';

const privateText = /@|%PDF-|\b(?:https?:\/\/|bearer\s)|[\p{Cc}\p{Cf}]/iu;
const activityLevels = new Set(['sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extremely_active']);
const goals = new Set(['weight_loss', 'weight_gain', 'maintenance']);
const mealTypes = new Set(['breakfast', 'lunch', 'dinner', 'snack']);
const macroQuestion = /\b(protein\w*|karbonhidrat\w*|carb\w*|makro\w*|macro\w*|yag\w*|fats?)\b/;
const personalEnergyIntent =/\b(almaliyim|tuketmeliyim|yemeliyim|icmeliyim|yakmaliyim|(?:kalori|enerji) ihtiyacim)\b/;

const labMarkers = [labDisclaimers.en, labDisclaimers.tr];
const labMarker = (content) => labMarkers.find((marker) => content.endsWith(marker));

// Keeps the conversation's latest lab interpretation available after it leaves the history
// window. A window that is not full already holds the whole conversation, a window that holds a
// lab reply already holds the latest one, and a turn with a new report replaces it.
async function readEarlierLabSummary(pool, { userId, conversationId, sequenceNumber, labResults }, history) {
  if (Array.isArray(labResults) || history.length < replyHistoryLimit) return undefined;
  if (history.some(({ role, content }) => role === 'assistant' && labMarker(content))) return undefined;
  const content = await findLatestLabReply(pool, userId, conversationId, sequenceNumber, labMarkers);
  const marker = typeof content === 'string' && labMarker(content);
  const summary = marker ? content.slice(0, -marker.length).trim() : '';
  return summary || undefined;
}

function requestedPlanDay(query) {
  const match = query.match(/\bday\s+(\d{1,2})\b|\b(\d{1,2})(?:\.\s*|\s+)gun\w*\b/);
  if (!match) return null;
  const day = Number(match[1] ?? match[2]);
  return day >= 1 && day <= 21 ? day : undefined;
}

function planDate(query, localDate) {
  const offset = /\b(tomorrow|yarin\w*)\b/.test(query) ? 1 : Number(/\b(yesterday|dun\w*)\b/.test(query)) * -1;
  const date = new Date(`${localDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function completedAge(birthDate, today) {
  if (!birthDate || birthDate > today) return null;
  const year = Number(today.slice(0, 4));
  return year - Number(birthDate.slice(0, 4)) - Number(today.slice(5) < birthDate.slice(5));
}

function preferences(values) {
  if (!Array.isArray(values)) return [];
  return values.filter((value) => typeof value === 'string').map((value) => value.trim())
    .filter((value) => value.length <= 80 && /^[\p{L}][\p{L} -]*$/u.test(value)).slice(0, 12);
}

function available(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value != null));
}

export function createChatContextLoader(pool, now = () => new Date()) {
  return async ({ userId, conversationId, sequenceNumber, content, labResults }, topics) => {
    const instant = now();
    const localDate = istanbulCalendarDate(instant);
    const query = normalizeNutritionText(content);
    const personal = /\b(my|me|i|mine|today|ben|benim|bana|bugun\w*|menum\w*|planim\w*|hedefim\w*|kilom\w*|yasim\w*)\b/.test(query);
    const planRelevant = /\b(my (?:(?:meal|nutrition|diet) )?(?:plan|menu)|(?:current|active) (?:meal )?plan|planim\w*|menum\w*|aktif (?:beslenme )?plani\w*)\b/.test(query);
    const dayNumber = planRelevant ? requestedPlanDay(query) : undefined;
    const energyRelevant = topics.includes('energy') && (personal || personalEnergyIntent.test(query));
    const bmiRelevant = personal && /\b(bmi|vki|vucut kitle indeksi)\b/.test(query);
    // A personal protein, fat, carbohydrate or macro question gets the same targets as meal plans.
    const macroRelevant = macroQuestion.test(query) && (personal || personalEnergyIntent.test(query));
    const targetsRelevant = energyRelevant || macroRelevant;
    const metricsRelevant = targetsRelevant || bmiRelevant || (personal && topics.includes('body-metrics'));
    const goalRelevant = targetsRelevant || (personal && /\b(goal|target|hedef\w*)\b/.test(query));
    // Food advice from lab results must fit the user's diet and allergies.
    const dietRelevant = planRelevant || Array.isArray(labResults) || (personal && topics.includes('dietary-preferences'));
    const [history, profileResult, planRows] = await Promise.all([
      listReplyHistory(pool, userId, conversationId, sequenceNumber),
      metricsRelevant || goalRelevant || dietRelevant ? findProfile(pool, userId) : null,
      dayNumber === undefined ? [] : listActivePlanMeals(pool, userId, dayNumber, planDate(query, localDate)),
    ]);
    const { profile, currentWeightKg } = profileResult ?? {};
    const wellnessContext = {};
    if (metricsRelevant) {
      Object.assign(wellnessContext, available({
        weightKg: currentWeightKg, heightCm: profile?.heightCm,
      }));
    }
    if (goalRelevant) {
      Object.assign(wellnessContext, available({
        goalType: goals.has(profile?.goalType) ? profile.goalType : null,
        targetWeightKg: profile?.targetWeightKg,
      }));
    }
    if (targetsRelevant) {
      Object.assign(wellnessContext, available({
        ageYears: completedAge(profile?.birthDate, localDate),
        sexForCalculation: ['male', 'female'].includes(profile?.sexForCalculation) ? profile.sexForCalculation : null,
        activityLevel: activityLevels.has(profile?.activityLevel) ? profile.activityLevel : null,
      }));
    }
    if (bmiRelevant || targetsRelevant) {
      const { bmi, bmrKcalPerDay, maintenanceKcalPerDay, targetKcalPerDay } =
        calculateHealthMetrics(profile, currentWeightKg, instant);
      Object.assign(wellnessContext, available({
        bmi: bmiRelevant ? bmi : null,
        bmrKcalPerDay: targetsRelevant ? bmrKcalPerDay : null,
        maintenanceKcalPerDay: targetsRelevant ? maintenanceKcalPerDay : null,
        targetKcalPerDay: targetsRelevant ? targetKcalPerDay : null,
        nutritionTargets: targetsRelevant ? calculateNutritionTargets(profile, currentWeightKg, targetKcalPerDay) : null,
      }));
    }
    if (dietRelevant) {
      const diet = profile?.dietaryPreferences;
      const dietaryPreferences = preferences(Array.isArray(diet) ? diet : diet?.preferences);
      const restrictions = preferences(diet?.restrictions);
      const allergies = preferences(diet?.allergies);
      if (dietaryPreferences.length) wellnessContext.dietaryPreferences = dietaryPreferences;
      if (restrictions.length) wellnessContext.restrictions = restrictions;
      if (allergies.length) wellnessContext.allergies = allergies;
    }
    const meals = planRows.filter(({ mealType, title }) => mealTypes.has(mealType) &&
      typeof title === 'string' && title.trim() && title.length <= 160 && !privateText.test(title))
      .map(({ mealType, title }) => ({ mealType, title: title.trim() }));
    if (meals.length) {
      const activePlan = { dayNumber: planRows[0].dayNumber, meals: [] };
      wellnessContext.activePlan = activePlan;
      for (const meal of meals) {
        activePlan.meals.push(meal);
        if ([...JSON.stringify(wellnessContext)].length > 4000) activePlan.meals.pop();
      }
      if (!activePlan.meals.length) delete wellnessContext.activePlan;
    }
    const labSummary = await readEarlierLabSummary(pool, { userId, conversationId, sequenceNumber, labResults }, history);
    return { history, wellnessContext, ...(labSummary && { labSummary }) };
  };
}

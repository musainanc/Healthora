import { ApiError } from '../middleware/errors.js';

export const maxPreviewPlanBytes = 2_096_128;

const mealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];

function invalid(field) {
  throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field });
}

function object(value, keys, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some((key) => !keys.includes(key))) invalid(field);
  return value;
}

function text(value, limit, field, optional = false) {
  if (optional && value == null) return null;
  if (typeof value !== 'string' || !value.isWellFormed() || value.includes('\0')) invalid(field);
  const result = optional ? value : value.trim();
  if ((!optional && !result) || [...result].length > limit) invalid(field);
  return result;
}

function nutrition(value, max, field) {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0 || value > max ||
      Number(value.toFixed(2)) !== value) invalid(field);
  return value;
}

function readMeal(input, field) {
  const meal = object(input, [
    'mealType', 'title', 'description', 'portionDescription', 'caloriesKcal', 'proteinG', 'carbsG', 'fatG',
  ], field);
  if (!mealTypes.includes(meal.mealType)) invalid(`${field}.mealType`);
  return {
    mealType: meal.mealType,
    title: text(meal.title, 200, `${field}.title`),
    description: text(meal.description, 1000, `${field}.description`, true),
    portionDescription: text(meal.portionDescription, 1000, `${field}.portionDescription`, true),
    caloriesKcal: nutrition(meal.caloriesKcal, 99999.99, `${field}.caloriesKcal`),
    proteinG: nutrition(meal.proteinG, 9999.99, `${field}.proteinG`),
    carbsG: nutrition(meal.carbsG, 9999.99, `${field}.carbsG`),
    fatG: nutrition(meal.fatG, 9999.99, `${field}.fatG`),
  };
}

export function readPlanSave(body) {
  const input = object(body, ['clientRequestId', 'plan'], 'body');
  const clientRequestId = text(input.clientRequestId, 128, 'clientRequestId');
  return { clientRequestId, ...readPlan(input.plan) };
}

export function readPlan(value) {
  const plan = object(value, ['title', 'days'], 'plan');
  const title = text(plan.title, 200, 'plan.title');
  if (!Array.isArray(plan.days) || plan.days.length !== 21) invalid('plan.days');

  const days = plan.days.map((inputDay, index) => {
    const field = `plan.days[${index}]`;
    const day = object(inputDay, ['dayNumber', 'meals', 'calorieTargetKcal', 'proteinTargetG'], field);
    if (!Number.isInteger(day.dayNumber) || day.dayNumber < 1 || day.dayNumber > 21) {
      invalid(`${field}.dayNumber`);
    }
    if (!Array.isArray(day.meals) || !day.meals.length) invalid(`${field}.meals`);
    return {
      dayNumber: day.dayNumber,
      calorieTargetKcal: nutrition(day.calorieTargetKcal, 99999.99, `${field}.calorieTargetKcal`),
      proteinTargetG: nutrition(day.proteinTargetG, 9999.99, `${field}.proteinTargetG`),
      meals: day.meals.map((meal, mealIndex) => readMeal(meal, `${field}.meals[${mealIndex}]`)),
    };
  });
  if (new Set(days.map((day) => day.dayNumber)).size !== 21) invalid('plan.days');
  days.sort((left, right) => left.dayNumber - right.dayNumber);
  return { title, days };
}

// Renaming changes only the title. Meals, dates and check-ins stay as they are.
export function readPlanRename(body) {
  const input = object(body, ['title'], 'body');
  return text(input.title, 200, 'title');
}

export function readPlanId(id) {
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) invalid('id');
  return id;
}

export function readProposalRequest(body) {
  const input = object(body, ['locale', 'currentPlan', 'currentPreview', 'planId', 'changeRequest', 'dayNumbers', 'mealTargets', 'dietaryPreference'], 'body');
  const { locale = 'tr', dayNumbers } = input;
  const preview = input.currentPreview === undefined ? undefined :
    object(input.currentPreview, ['plan', 'dietaryPreference', 'sourceReferences'], 'currentPreview');
  if (preview && (input.currentPlan !== undefined || input.planId !== undefined)) invalid('currentPreview');
  if (preview?.dietaryPreference !== undefined && !['vegetarian', 'vegan'].includes(preview.dietaryPreference)) {
    invalid('currentPreview.dietaryPreference');
  }
  if ((dayNumbers !== undefined || input.mealTargets !== undefined) &&
      preview?.dietaryPreference && input.dietaryPreference !== undefined &&
      input.dietaryPreference !== preview.dietaryPreference) invalid('dietaryPreference');
  const dietaryPreference = input.dietaryPreference ?? preview?.dietaryPreference;
  if (!['tr', 'en'].includes(locale)) invalid('locale');
  if (input.dietaryPreference !== undefined && !['vegetarian', 'vegan'].includes(input.dietaryPreference)) invalid('dietaryPreference');
  const changeRequest = input.changeRequest === undefined ? undefined : text(input.changeRequest, 1000, 'changeRequest');
  const currentPlan = preview ? readPlan(preview.plan) :
    input.currentPlan === undefined ? undefined : readPlan(input.currentPlan);
  if (currentPlan && Buffer.byteLength(JSON.stringify(currentPlan)) > maxPreviewPlanBytes) invalid('currentPlan');
  if (input.planId !== undefined && typeof input.planId !== 'string') invalid('planId');
  const planId = input.planId === undefined ? undefined : readPlanId(input.planId);
  if (planId && currentPlan) invalid('planId');
  if (dayNumbers !== undefined &&
      ((!currentPlan && !planId) || !changeRequest ||
       !Array.isArray(dayNumbers) || !dayNumbers.length || new Set(dayNumbers).size !== dayNumbers.length ||
       dayNumbers.some((day) => !Number.isInteger(day) || day < 1 || day > 21))) invalid('dayNumbers');
  let mealTargets;
  if (input.mealTargets !== undefined) {
    if ((!currentPlan && !planId) || !changeRequest ||
        !Array.isArray(input.mealTargets) || !input.mealTargets.length || input.mealTargets.length > 100) invalid('mealTargets');
    mealTargets = input.mealTargets.map((item) => {
      const { dayNumber, position } = object(item, ['dayNumber', 'position'], 'mealTargets');
      if (!Number.isInteger(dayNumber) || dayNumber < 1 || dayNumber > 21 || dayNumbers?.includes(dayNumber) ||
          !Number.isSafeInteger(position) || position < 1) invalid('mealTargets');
      return { dayNumber, position };
    });
    if (new Set(mealTargets.map(({ dayNumber, position }) => `${dayNumber}:${position}`)).size !== mealTargets.length) {
      invalid('mealTargets');
    }
  }
  return { locale, currentPlan, planId, changeRequest, dayNumbers, mealTargets, dietaryPreference };
}

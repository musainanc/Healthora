import { ApiError } from '../middleware/errors.js';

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
  const plan = object(input.plan, ['title', 'days'], 'plan');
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
  return { clientRequestId, title, days };
}

export function readPlanId(id) {
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) invalid('id');
  return id;
}

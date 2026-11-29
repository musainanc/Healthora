import { isCalendarDate, istanbulCalendarDate } from '../calendar-date.js';
import { ApiError } from '../middleware/errors.js';

const profileFields = new Set([
  'birthDate', 'heightCm', 'sexForCalculation', 'activityLevel',
  'goalType', 'targetWeightKg', 'dietaryPreferences',
]);
const weightFields = new Set(['weightKg', 'measuredAt']);
const goalFields = new Set(['goalType', 'targetWeightKg']);
const goalTypes = new Set(['weight_loss', 'weight_gain', 'maintenance']);
const instantPattern = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

function invalid(field) {
  throw new ApiError(422, 'VALIDATION_FAILED', 'The request contains an invalid value.', { field });
}

function checkBody(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('body');
  if (Object.keys(body).some((field) => !fields.has(field))) invalid('body');
}

function positiveDecimal(value, field) {
  if (typeof value !== 'number' || !/^\d{1,3}(?:\.\d{1,2})?$/.test(String(value)) || value <= 0) {
    invalid(field);
  }
  return value;
}

function validText(value) {
  return value.isWellFormed() && !value.includes('\u0000');
}

function optionalText(value, field) {
  if (value == null) return null;
  if (typeof value !== 'string' || !value.trim() || !validText(value)) invalid(field);
  return value.trim();
}

function preferencesJson(value) {
  if (value == null) return null;
  if (typeof value !== 'object') invalid('dietaryPreferences');

  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (typeof current === 'string' && !validText(current)) invalid('dietaryPreferences');
    if (typeof current === 'number' && !Number.isFinite(current)) invalid('dietaryPreferences');
    if (current && typeof current === 'object') {
      for (const [key, entry] of Object.entries(current)) {
        if (!validText(key)) invalid('dietaryPreferences');
        pending.push(entry);
      }
    }
  }

  try {
    return JSON.stringify(value);
  } catch {
    invalid('dietaryPreferences');
  }
}

function readGoalType(value) {
  if (value != null && !goalTypes.has(value)) invalid('goalType');
  return value ?? null;
}

function readTargetWeight(value) {
  return value == null ? null : positiveDecimal(value, 'targetWeightKg');
}

export function readGoal(body) {
  checkBody(body, goalFields);
  return {
    goalType: readGoalType(body.goalType),
    targetWeightKg: readTargetWeight(body.targetWeightKg),
  };
}

export function readProfile(body) {
  checkBody(body, profileFields);
  const { birthDate, heightCm, sexForCalculation, activityLevel, dietaryPreferences } = body;
  if (birthDate != null && (!isCalendarDate(birthDate) || birthDate > istanbulCalendarDate(new Date()))) {
    invalid('birthDate');
  }
  const goalType = readGoalType(body.goalType);

  return {
    birthDate: birthDate ?? null,
    heightCm: heightCm == null ? null : positiveDecimal(heightCm, 'heightCm'),
    sexForCalculation: optionalText(sexForCalculation, 'sexForCalculation'),
    activityLevel: optionalText(activityLevel, 'activityLevel'),
    goalType,
    targetWeightKg: readTargetWeight(body.targetWeightKg),
    dietaryPreferences: preferencesJson(dietaryPreferences),
  };
}

export function readWeight(body, { partial }) {
  checkBody(body, weightFields);
  if (partial && Object.keys(body).length === 0) invalid('body');

  const { weightKg, measuredAt } = body;
  const weight = partial && weightKg === undefined ? null : positiveDecimal(weightKg, 'weightKg');
  if (measuredAt === undefined) return { weightKg: weight, measuredAt: null };

  const parts = typeof measuredAt === 'string' && instantPattern.exec(measuredAt);
  const time = parts ? Date.parse(measuredAt) : Number.NaN;
  if (!parts || !isCalendarDate(parts[1]) || !Number.isFinite(time) || time > Date.now()) invalid('measuredAt');
  const instant = new Date(time);
  if (instant.getUTCFullYear() < 1) invalid('measuredAt');
  return { weightKg: weight, measuredAt: instant.toISOString() };
}

export function readWeightId(value) {
  if (!/^[1-9]\d{0,18}$/.test(value) ||
      (value.length === 19 && value > '9223372036854775807')) {
    invalid('id');
  }
  return value;
}

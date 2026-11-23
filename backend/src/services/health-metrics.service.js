import { isCalendarDate, istanbulCalendarDate } from '../calendar-date.js';

// Weight and height are stored to two decimals. One kcal equals 80 BMR units,
// so both the 10 × kg and 6.25 × cm terms use exact integer arithmetic.
const bmrUnitsPerKcal = 80;
const energyUnitsPerKcal = bmrUnitsPerKcal * 1000;
const sexAdjustments = new Map([['male', 5], ['female', -161]]);
const activityMultipliers = new Map([
  ['sedentary', 1200],
  ['lightly_active', 1375],
  ['moderately_active', 1550],
  ['very_active', 1725],
  ['extremely_active', 1900],
]);
const goalAdjustments = new Map([['weight_loss', -250], ['weight_gain', 250], ['maintenance', 0]]);

function toHundredths(value) {
  if (!Number.isFinite(value) || value <= 0 || value > 999.99) return null;
  const hundredths = Math.round(value * 100);
  return hundredths / 100 === value ? hundredths : null;
}

function completedYears(birthDate, today) {
  if (!isCalendarDate(birthDate) || birthDate > today) return null;
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  // Comparing the month and day advances February 29 birthdays on March 1 in non-leap years.
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

function estimateBmr(profile, weight, height, today) {
  const age = completedYears(profile.birthDate, today);
  const adjustment = sexAdjustments.get(profile.sexForCalculation);
  if (weight === null || height === null || age === null || age < 18 || adjustment === undefined) return null;
  const units = weight * 8 + height * 5 + (adjustment - 5 * age) * bmrUnitsPerKcal;
  return units > 0 ? units : null;
}

function estimateTarget({ goalType, targetWeightKg }, weight, bmr, maintenance) {
  const adjustment = goalAdjustments.get(goalType);
  if (maintenance === null || adjustment === undefined) return null;
  if (targetWeightKg != null && adjustment !== 0) {
    const target = toHundredths(targetWeightKg);
    if (target === null) return null;
    if (goalType === 'weight_loss' && target >= weight) return null;
    if (goalType === 'weight_gain' && target <= weight) return null;
  }
  const units = maintenance + adjustment * energyUnitsPerKcal;
  return units >= bmr * 1000 ? units : null;
}

export function calculateHealthMetrics(profile, currentWeightKg, now = new Date()) {
  return calculateHealthMetricsOnDate(profile, currentWeightKg, istanbulCalendarDate(now));
}

export function calculateHealthMetricsOnDate(profile, currentWeightKg, today) {
  const inputs = profile ?? {};
  const weight = toHundredths(currentWeightKg);
  const height = toHundredths(inputs.heightCm);
  // Convert stored hundredths of kg and cm to hundredths of kg/m² before rounding.
  const bmi = weight === null || height === null ? null : Math.round(weight * 100_000_000 / height ** 2) / 100;
  const bmr = estimateBmr(inputs, weight, height, today);
  const multiplier = activityMultipliers.get(inputs.activityLevel);
  const maintenance = bmr === null || multiplier === undefined ? null : bmr * multiplier;
  const target = estimateTarget(inputs, weight, bmr, maintenance);
  return {
    bmi,
    bmrKcalPerDay: bmr === null ? null : Math.round(bmr / bmrUnitsPerKcal),
    maintenanceKcalPerDay: maintenance === null ? null : Math.round(maintenance / energyUnitsPerKcal),
    targetKcalPerDay: target === null ? null : Math.round(target / energyUnitsPerKcal),
  };
}

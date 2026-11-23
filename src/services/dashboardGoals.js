export const apiGoalTypes = { lose: "weight_loss", maintain: "maintenance", gain: "weight_gain" };

export const goalOptions = [
  { value: "lose", labelKey: "goals.lose.label", descriptionKey: "goals.lose.description", icon: "trend-down" },
  { value: "maintain", labelKey: "goals.maintain.label", descriptionKey: "goals.maintain.description", icon: "balance" },
  { value: "gain", labelKey: "goals.gain.label", descriptionKey: "goals.gain.description", icon: "trend-up" },
];

export const strategyOptions = [
  { value: "gradual", labelKey: "goals.gradual" },
  { value: "steady", labelKey: "goals.steady" },
];

export const heightRangeCm = { min: 50, max: 250 };
export const weightRangeKg = { min: 20, max: 500 };

export function isMeasurementInRange(value, { min, max }) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function parsePositiveDecimal(input) {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(value)) return NaN;

  const measurement = Number(value.replace(",", "."));
  return Number.isFinite(measurement) && measurement > 0 ? measurement : NaN;
}

export function parseApiMeasurement(input) {
  const value = parsePositiveDecimal(input);
  return /^\d{1,3}(?:\.\d{1,2})?$/.test(String(value)) ? value : NaN;
}

export function classifyBmi(bmi) {
  return !Number.isFinite(bmi) ? null
    : bmi < 18.5 ? "Düşük kilolu"
    : bmi < 25 ? "Normal aralık"
    : bmi < 30 ? "Fazla kilolu"
    : "Obezite aralığı";
}

export function withUpdatedMeasurements(profile, weightKg, heightCm = profile.heightCm) {
  if (!isMeasurementInRange(weightKg, weightRangeKg) || !isMeasurementInRange(heightCm, heightRangeCm)) return profile;
  if (weightKg === profile.weightKg && heightCm === profile.heightCm) return profile;

  const heightM = heightCm / 100;
  const bmiKgPerM2 = heightM > 0 ? weightKg / heightM ** 2 : NaN;
  const bmiClassification = classifyBmi(bmiKgPerM2) ?? "—";

  return { ...profile, weightKg, heightCm, bmiKgPerM2, bmiClassification };
}

export function validateWeightGoal(weightKg, targetWeightKg, goalType) {
  if (!isMeasurementInRange(weightKg, weightRangeKg)) {
    return "validation.currentWeightRange";
  }
  if (!goalOptions.some((option) => option.value === goalType)) {
    return "validation.goalType";
  }
  if (!isMeasurementInRange(targetWeightKg, weightRangeKg)) {
    return "validation.targetWeightRange";
  }
  if (goalType === "lose" && targetWeightKg >= weightKg) {
    return "validation.loseWeight";
  }
  if (goalType === "gain" && targetWeightKg <= weightKg) {
    return "validation.gainWeight";
  }
  if (goalType === "maintain" && targetWeightKg !== weightKg) {
    return "validation.maintainWeight";
  }
  return "";
}

export function formatDashboardNumber(value, maximumFractionDigits = 0, locale = "tr-TR") {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value)
    : "—";
}

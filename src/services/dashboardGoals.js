export const apiGoalTypes = { lose: "weight_loss", maintain: "maintenance", gain: "weight_gain" };

export const goalOptions = [
  { value: "lose", labelKey: "goals.lose.label", descriptionKey: "goals.lose.description", icon: "trend-down" },
  { value: "maintain", labelKey: "goals.maintain.label", descriptionKey: "goals.maintain.description", icon: "balance" },
  { value: "gain", labelKey: "goals.gain.label", descriptionKey: "goals.gain.description", icon: "trend-up" },
];

export function parsePositiveDecimal(input) {
  const value = input.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(value)) return Number.NaN;

  const measurement = Number(value.replace(",", "."));
  return Number.isFinite(measurement) && measurement > 0 ? measurement : Number.NaN;
}

export function parseApiMeasurement(input) {
  const value = parsePositiveDecimal(input);
  return /^\d{1,3}(?:\.\d{1,2})?$/.test(String(value)) ? value : Number.NaN;
}

export function classifyBmi(bmi) {
  return !Number.isFinite(bmi) ? null
    : bmi < 18.5 ? "Düşük kilolu"
    : bmi < 25 ? "Normal aralık"
    : bmi < 30 ? "Fazla kilolu"
    : "Obezite aralığı";
}

export function formatDashboardNumber(value, maximumFractionDigits = 0, locale = "tr-TR") {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(locale, { maximumFractionDigits }).format(value)
    : "—";
}

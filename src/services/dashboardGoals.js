export const goalOptions = [
  { value: "lose", label: "Kilo ver", description: "Daha düşük bir hedef", icon: "trend-down" },
  { value: "maintain", label: "Kilomu koru", description: "Mevcut dengeni sürdür", icon: "balance" },
  { value: "gain", label: "Kilo al", description: "Daha yüksek bir hedef", icon: "trend-up" },
];

// Demo configuration, not a personalized nutrition recommendation.
export const strategyOptions = [
  { value: "gradual", label: "Kademeli", adjustmentKcal: 200 },
  { value: "steady", label: "Standart", adjustmentKcal: 300 },
];

export function getTargetCaloriesKcal(maintenanceCaloriesKcal, goalType, strategy) {
  const selectedStrategy = strategyOptions.find((option) => option.value === strategy);
  const selectedGoal = goalOptions.find((option) => option.value === goalType);

  if (!Number.isFinite(maintenanceCaloriesKcal) || maintenanceCaloriesKcal <= 0 || !selectedStrategy || !selectedGoal) {
    return null;
  }

  const direction = goalType === "lose" ? -1 : goalType === "gain" ? 1 : 0;
  const targetCaloriesKcal = maintenanceCaloriesKcal + direction * selectedStrategy.adjustmentKcal;
  return targetCaloriesKcal > 0 ? targetCaloriesKcal : null;
}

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

export function withUpdatedMeasurements(profile, weightKg, heightCm = profile.heightCm) {
  if (!isMeasurementInRange(weightKg, weightRangeKg) || !isMeasurementInRange(heightCm, heightRangeCm)) return profile;
  if (weightKg === profile.weightKg && heightCm === profile.heightCm) return profile;

  const heightM = heightCm / 100;
  const bmiKgPerM2 = heightM > 0 ? weightKg / heightM ** 2 : NaN;
  const bmiClassification = !Number.isFinite(bmiKgPerM2) ? "—"
    : bmiKgPerM2 < 18.5 ? "Düşük kilolu"
    : bmiKgPerM2 < 25 ? "Normal aralık"
    : bmiKgPerM2 < 30 ? "Fazla kilolu"
    : "Obezite aralığı";

  return { ...profile, weightKg, heightCm, bmiKgPerM2, bmiClassification };
}

export function validateWeightGoal(weightKg, targetWeightKg, goalType) {
  if (!isMeasurementInRange(weightKg, weightRangeKg)) {
    return `Mevcut kilo için ${weightRangeKg.min}–${weightRangeKg.max} kg arasında bir değer girin.`;
  }
  if (!goalOptions.some((option) => option.value === goalType)) {
    return "Lütfen bir kilo hedefi seçin.";
  }
  if (!isMeasurementInRange(targetWeightKg, weightRangeKg)) {
    return `Hedef kilo için ${weightRangeKg.min}–${weightRangeKg.max} kg arasında bir değer girin.`;
  }
  if (goalType === "lose" && targetWeightKg >= weightKg) {
    return "Kilo vermek için hedef kilo mevcut kilodan düşük olmalıdır.";
  }
  if (goalType === "gain" && targetWeightKg <= weightKg) {
    return "Kilo almak için hedef kilo mevcut kilodan yüksek olmalıdır.";
  }
  if (goalType === "maintain" && targetWeightKg !== weightKg) {
    return "Kiloyu koruma hedefinde hedef kilo mevcut kiloyla aynı olmalıdır.";
  }
  return "";
}

export function formatDashboardNumber(value, maximumFractionDigits = 0) {
  return Number.isFinite(value)
    ? new Intl.NumberFormat("tr-TR", { maximumFractionDigits }).format(value)
    : "—";
}

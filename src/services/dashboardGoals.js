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

export function validateWeightGoal(weightKg, targetWeightKg, goalType) {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return "Hedef belirlemek için geçerli bir mevcut kilo gereklidir.";
  }
  if (!goalOptions.some((option) => option.value === goalType)) {
    return "Lütfen bir kilo hedefi seçin.";
  }
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return "Lütfen sıfırdan büyük, geçerli bir hedef kilo girin.";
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

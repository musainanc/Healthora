export const goalOptions = [
  { value: "lose", labelKey: "goals.lose.label", descriptionKey: "goals.lose.description", icon: "trend-down" },
  { value: "maintain", labelKey: "goals.maintain.label", descriptionKey: "goals.maintain.description", icon: "balance" },
  { value: "gain", labelKey: "goals.gain.label", descriptionKey: "goals.gain.description", icon: "trend-up" },
];

// Demo configuration, not a personalized nutrition recommendation.
export const strategyOptions = [
  { value: "gradual", labelKey: "goals.gradual", adjustmentKcal: 200 },
  { value: "steady", labelKey: "goals.steady", adjustmentKcal: 300 },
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
    return "validation.currentWeight";
  }
  if (!goalOptions.some((option) => option.value === goalType)) {
    return "validation.goalType";
  }
  if (!Number.isFinite(targetWeightKg) || targetWeightKg <= 0) {
    return "validation.targetWeight";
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

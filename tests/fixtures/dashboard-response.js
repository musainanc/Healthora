export function emptyDashboard(profile, date) {
  return {
    profile,
    onboardingComplete: Boolean(profile),
    latestWeight: null,
    metrics: {
      currentWeightKg: null, bmi: null, bmrKcalPerDay: null, maintenanceKcalPerDay: null, targetKcalPerDay: null,
    },
    goal: null,
    activePlan: null,
    today: { date, planId: null, dayNumber: null, calorieTargetKcal: null, proteinTargetG: null, followedPlan: null, meals: [] },
    adherence: { checkDate: date, todayStatus: "unanswered", streakCount: 0 },
  };
}

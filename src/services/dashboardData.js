// UI fixtures only. Replace the Dashboard's data prop with API data when available.
// These measurements do not belong to the authenticated user.
export const mockDashboardData = {
  isMock: true,
  profile: {
    weightKg: 72,
    heightCm: 175,
    bmiKgPerM2: 23.5,
    bmiClassification: "Normal aralık",
    bmrKcal: 1630,
    maintenanceCaloriesKcal: 2300,
  },
  dailySummary: {
    consumedCaloriesKcal: 1420,
    waterIntakeMl: 1500,
    waterTargetMl: 2500,
  },
  goal: {
    type: "maintain",
    targetWeightKg: 72,
    strategy: "gradual",
  },
};

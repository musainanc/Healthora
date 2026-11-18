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

export function getMockCalendarSummaries(today) {
  const { waterIntakeMl, consumedCaloriesKcal } = mockDashboardData.dailySummary;
  const { weightKg } = mockDashboardData.profile;
  const samples = [
    [0, { waterIntakeMl, consumedCaloriesKcal, weightKg }],
    [-2, { waterIntakeMl: 1900, consumedCaloriesKcal: 1830, weightKg: 72.2 }],
    [-5, { waterIntakeMl: 2100, consumedCaloriesKcal: 1960, weightKg: 72.4 }],
  ];

  return new Map(samples.map(([offset, summary]) => {
    const date = new Date(today);
    date.setUTCDate(date.getUTCDate() + offset);
    return [date.toISOString().slice(0, 10), summary];
  }));
}

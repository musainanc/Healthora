// Sums a meal field only when every meal supplies it, so an unknown value is never shown as a total.
function mealTotal(meals, field) {
  if (!meals?.length || !meals.every((meal) => Number.isFinite(meal[field]))) return null;
  return meals.reduce((total, meal) => total + meal[field], 0);
}

// A day's stored calorie and protein targets win over meal sums; carbs and fat come from the meals.
export function dayTotals(day, meals = day?.meals) {
  return {
    caloriesKcal: Number.isFinite(day?.calorieTargetKcal) ? day.calorieTargetKcal : mealTotal(meals, "caloriesKcal"),
    proteinG: Number.isFinite(day?.proteinTargetG) ? day.proteinTargetG : mealTotal(meals, "proteinG"),
    carbsG: mealTotal(meals, "carbsG"),
    fatG: mealTotal(meals, "fatG"),
  };
}

export function planAverages(days) {
  const average = (field) => {
    const values = days.map((day) => dayTotals(day)[field]).filter(Number.isFinite);
    return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
  };
  return { caloriesKcal: average("caloriesKcal"), proteinG: average("proteinG") };
}

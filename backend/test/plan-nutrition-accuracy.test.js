import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateNutritionTargets } from '../src/services/nutrition-targets.service.js';
import { readChunk, reconcileMealEnergy } from '../src/services/plan-proposal.service.js';

const meal = (overrides) => ({
  mealType: 'snack', title: 'Banana', caloriesKcal: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4, ...overrides,
});

test('a meal whose energy contradicts its macronutrients takes the macronutrient energy', () => {
  // 4 × 1.3 + 4 × 27 + 9 × 0.4 = 116.8 kcal, so an estimate of 350 kcal for one banana is replaced.
  assert.equal(reconcileMealEnergy(meal({ caloriesKcal: 350 })).caloriesKcal, 116.8);
});

test('small gaps from fibre and rounding keep the reported energy', () => {
  assert.equal(reconcileMealEnergy(meal()).caloriesKcal, 105);
  const lunch = meal({ caloriesKcal: 560, proteinG: 30, carbsG: 60, fatG: 20 });
  assert.equal(reconcileMealEnergy(lunch).caloriesKcal, 560);
});

test('incomplete or empty macronutrients leave the energy unchanged', () => {
  assert.equal(reconcileMealEnergy(meal({ caloriesKcal: 350, fatG: null })).caloriesKcal, 350);
  assert.equal(reconcileMealEnergy(meal({ caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 })).caloriesKcal, 0);
});

const day = (dayNumber, kcalPerMeal) => ({
  dayNumber,
  meals: ['breakfast', 'lunch', 'dinner', 'snack'].map((mealType) => ({
    mealType, title: `${mealType} ${dayNumber}`, portionDescription: '100 g',
    // Macronutrients that match the stated energy, so reconciliation leaves it unchanged.
    caloriesKcal: kcalPerMeal, proteinG: kcalPerMeal / 16, carbsG: kcalPerMeal / 8, fatG: kcalPerMeal / 36,
  })),
});

test('a new day far from the daily energy target is rejected so another attempt runs', () => {
  const result = (kcalPerMeal) => ({ plan: { title: 'Plan', days: [day(1, kcalPerMeal), day(2, 500)] }, excerptIds: [] });
  const options = { targetKcal: 2000 };
  assert.equal(readChunk(result(500), [1, 2], false, 'en', options).byNumber.size, 2);
  assert.throws(() => readChunk(result(1000), [1, 2], false, 'en', options), { code: 'AI_UPSTREAM_ERROR' });
  assert.throws(() => readChunk(result(200), [1, 2], false, 'en', options), { code: 'AI_UPSTREAM_ERROR' });
  // Without a target, or for days that only change single meals, the total is not checked.
  assert.equal(readChunk(result(1000), [1, 2], false, 'en').byNumber.size, 2);
  assert.equal(readChunk(result(1000), [1, 2], false, 'en', { ...options, fullDays: [2] }).byNumber.size, 2);
});

test('a new day far outside the protein or fat targets is rejected so another attempt runs', () => {
  const nutritionTargets = calculateNutritionTargets(
    { goalType: 'weight_gain', activityLevel: 'sedentary', heightCm: 180, targetWeightKg: 80 }, 75, 2800);
  // Four meals of 700 kcal each with the given protein and fat per meal; carbohydrates fill the rest.
  const dayWith = (dayNumber, proteinPerMeal, fatPerMeal) => ({
    dayNumber,
    meals: ['breakfast', 'lunch', 'dinner', 'snack'].map((mealType) => ({
      mealType, title: `${mealType} ${dayNumber}`, portionDescription: '100 g', caloriesKcal: 700,
      proteinG: proteinPerMeal, fatG: fatPerMeal, carbsG: (700 - 4 * proteinPerMeal - 9 * fatPerMeal) / 4,
    })),
  });
  const read = (...days) => readChunk({ plan: { title: 'Plan', days }, excerptIds: [] }, days.map(({ dayNumber }) => dayNumber),
    false, 'en', { targetKcal: 2800, nutritionTargets });
  assert.equal(read(dayWith(1, 30, 23)).byNumber.size, 1);
  // 180 g of protein for a 75 kg user (2.4 g/kg) is rejected.
  assert.throws(() => read(dayWith(1, 30, 23), dayWith(2, 45, 23)), { code: 'AI_UPSTREAM_ERROR' });
  // So is a day far below the protein range, or with half of its energy from fat.
  assert.throws(() => read(dayWith(1, 20, 23)), { code: 'AI_UPSTREAM_ERROR' });
  assert.throws(() => read(dayWith(1, 30, 39)), { code: 'AI_UPSTREAM_ERROR' });
  // Days that only change single meals keep their totals unchecked.
  assert.equal(readChunk({ plan: { title: 'Plan', days: [dayWith(1, 45, 23)] }, excerptIds: [] }, [1], false, 'en',
    { targetKcal: 2800, nutritionTargets, fullDays: [] }).byNumber.size, 1);
});

test('the fallback plan title never mentions a number of days', () => {
  const untitled = { plan: { days: [day(1, 500)] }, excerptIds: [] };
  assert.equal(readChunk(untitled, [1], false, 'tr').title, 'Beslenme programım');
  assert.equal(readChunk(untitled, [1], false, 'en').title, 'My meal plan');
});

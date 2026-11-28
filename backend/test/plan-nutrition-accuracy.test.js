import assert from 'node:assert/strict';
import { test } from 'node:test';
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

test('the fallback plan title never mentions a number of days', () => {
  const untitled = { plan: { days: [day(1, 500)] }, excerptIds: [] };
  assert.equal(readChunk(untitled, [1], false, 'tr').title, 'Beslenme programım');
  assert.equal(readChunk(untitled, [1], false, 'en').title, 'My meal plan');
});

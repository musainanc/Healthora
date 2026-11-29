import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateNutritionTargets } from '../src/services/nutrition-targets.service.js';

const profile = (overrides) => ({ goalType: 'maintenance', activityLevel: 'sedentary', heightCm: 180, ...overrides });
const energyOf = ({ proteinG, fatG, carbsG }) => 4 * proteinG.target + 9 * fatG.target + 4 * carbsG.target;

test('a 75 kg user gaining weight gets protein per kilogram, not a share of a high energy target', () => {
  const targets = calculateNutritionTargets(profile({ goalType: 'weight_gain', targetWeightKg: 80 }), 75, 2800);
  // 1.4 to 1.8 g/kg with 1.6 g/kg as the target: 105 to 135 g, far from the unrealistic 180 g.
  assert.deepEqual(targets.proteinG, { min: 105, target: 120, max: 135 });
  assert.deepEqual(targets.proteinGPerKg, { min: 1.4, target: 1.6, max: 1.8 });
  assert.equal(targets.referenceWeightKg, 75);
  assert.deepEqual(targets.energyKcal, { min: 2660, target: 2800, max: 2940 });
  // Fat is 25 to 35 percent of energy; carbohydrates supply the rest of the surplus.
  assert.deepEqual(targets.fatG, { min: 78, target: 93, max: 109 });
  assert.deepEqual(targets.carbsG, { min: 320, target: 370, max: 420 });
  assert.ok(Math.abs(energyOf(targets) - 2800) <= 28);
});

test('each goal has its own protein band', () => {
  const at = (goalType, activityLevel = 'sedentary') =>
    calculateNutritionTargets(profile({ goalType, activityLevel }), 80, 2400).proteinGPerKg;
  assert.deepEqual(at('weight_loss'), { min: 1.2, target: 1.4, max: 1.6 });
  assert.deepEqual(at('maintenance'), { min: 1, target: 1.2, max: 1.4 });
  assert.deepEqual(at('maintenance', 'moderately_active'), { min: 1.2, target: 1.4, max: 1.6 });
  assert.deepEqual(at('weight_gain'), { min: 1.4, target: 1.6, max: 1.8 });
  // Very active users get 0.2 g/kg more when losing or gaining.
  assert.deepEqual(at('weight_loss', 'very_active'), { min: 1.4, target: 1.6, max: 1.8 });
  assert.deepEqual(at('weight_gain', 'extremely_active'), { min: 1.6, target: 1.8, max: 2 });
  // A missing goal uses the maintenance band.
  assert.deepEqual(at(null), { min: 1, target: 1.2, max: 1.4 });
});

test('above a BMI of 25 protein is based on the weight at BMI 25', () => {
  const targets = calculateNutritionTargets(profile({ goalType: 'weight_loss', heightCm: 170 }), 110, 1800);
  // 25 × 1.7² = 72.25 kg, so 1.2 to 1.6 g/kg gives 87 to 116 g instead of 132 to 176 g.
  assert.equal(targets.referenceWeightKg, 72.25);
  assert.deepEqual(targets.proteinG, { min: 87, target: 101, max: 116 });
  assert.ok(Math.abs(energyOf(targets) - 1800) <= 18);
});

test('a low energy target keeps at least 130 g of carbohydrate by trimming fat first', () => {
  const targets = calculateNutritionTargets(profile({ goalType: 'weight_loss', heightCm: 165 }), 60, 1200);
  assert.deepEqual(targets.proteinG, { min: 72, target: 84, max: 96 });
  assert.equal(targets.carbsG.target, 130);
  assert.ok(targets.fatG.target >= targets.fatG.min && targets.fatG.target < 1200 * 0.3 / 9);
  assert.ok(Math.abs(energyOf(targets) - 1200) <= 12);
  for (const range of [targets.proteinG, targets.fatG, targets.carbsG]) {
    assert.ok(range.min <= range.target && range.target <= range.max, JSON.stringify(range));
  }
});

test('protein never exceeds 35 percent of energy', () => {
  const targets = calculateNutritionTargets(profile({ goalType: 'weight_gain', activityLevel: 'extremely_active', heightCm: 200 }), 100, 1500);
  assert.equal(targets.proteinG.max, Math.round(1500 * 0.35 / 4));
  assert.ok(targets.proteinG.target <= targets.proteinG.max && targets.proteinG.min <= targets.proteinG.max);
});

test('without an energy target only protein is supplied, and without a weight nothing is', () => {
  const proteinOnly = calculateNutritionTargets(profile({ goalType: 'weight_gain' }), 75, null);
  assert.deepEqual(proteinOnly.proteinG, { min: 105, target: 120, max: 135 });
  assert.equal(proteinOnly.energyKcal, null);
  assert.equal(proteinOnly.fatG, null);
  assert.equal(proteinOnly.carbsG, null);
  assert.equal(calculateNutritionTargets(profile(), null, 2000), null);
  assert.equal(calculateNutritionTargets(profile(), 0, 2000), null);
  // A missing height uses the measured weight.
  assert.equal(calculateNutritionTargets(profile({ heightCm: null }), 120, 2500).referenceWeightKg, 120);
});

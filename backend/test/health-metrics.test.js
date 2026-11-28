import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateHealthMetrics } from '../src/services/health-metrics.service.js';

const profile = {
  birthDate: '2001-11-19',
  heightCm: 180,
  sexForCalculation: 'male',
  activityLevel: 'sedentary',
  goalType: 'weight_loss',
  targetWeightKg: 75,
};
const now = new Date('2026-11-18T21:00:00.000Z');

const examples = [
  ['weight loss', {}, 80, [24.69, 1805, 2166, 1733]],
  ['weight gain', { goalType: 'weight_gain', targetWeightKg: 85 }, 80, [24.69, 1805, 2166, 2416]],
  ['moderate activity', { goalType: 'maintenance', activityLevel: 'moderately_active' }, 80, [24.69, 1805, 2798, 2798]],
  ['female and light activity', {
    goalType: 'maintenance', activityLevel: 'lightly_active', sexForCalculation: 'female',
  }, 80, [24.69, 1639, 2254, 2254]],
  ['inconsistent loss', { targetWeightKg: 85 }, 80, [24.69, 1805, 2166, null]],
  ['inconsistent gain at equal weight', { goalType: 'weight_gain', targetWeightKg: 80 }, 80, [24.69, 1805, 2166, null]],
  ['omitted target', { targetWeightKg: null }, 80, [24.69, 1805, 2166, 1733]],
  ['missing birth date', { birthDate: null }, 80, [24.69, null, null, null]],
  ['invalid historical birth date', { birthDate: '2001-02-29' }, 80, [24.69, null, null, null]],
  ['unsupported calculation sex', { sexForCalculation: 'unspecified' }, 80, [24.69, null, null, null]],
  ['unsupported historical activity', { activityLevel: 'moderate' }, 80, [24.69, 1805, null, null]],
  ['missing goal type', { goalType: null }, 80, [24.69, 1805, 2166, null]],
  ['missing height', { heightCm: null }, 80, [null, null, null, null]],
  ['no weight', {}, null, [null, null, null, null]],
  ['nonpositive raw BMR', {
    birthDate: '1916-01-01', heightCm: 80, sexForCalculation: 'female', goalType: 'maintenance',
  }, 20, [31.25, null, null, null]],
  ['loss floor never exceeds maintenance', { heightCm: 100, targetWeightKg: null }, 20, [20, 705, 846, 846]],
  ['male loss floor', { heightCm: 139.2, targetWeightKg: 45 }, 50, [25.8, 1250, 1500, 1500]],
  ['female loss floor', {
    birthDate: '1981-11-19', heightCm: 155, sexForCalculation: 'female', targetWeightKg: 45,
  }, 50, [20.81, 1083, 1299, 1200]],
  ['loss deficit cap', { heightCm: 190, activityLevel: 'very_active', targetWeightKg: 100 }, 120, [33.24, 2268, 3911, 3161]],
  ['gain surplus cap', {
    heightCm: 190, activityLevel: 'very_active', goalType: 'weight_gain', targetWeightKg: 130,
  }, 120, [33.24, 2268, 3911, 4303]],
  ['minimum gain surplus', {
    goalType: 'weight_gain', sexForCalculation: 'female', heightCm: 160, targetWeightKg: 60,
  }, 55, [21.48, 1264, 1517, 1767]],
  ['round only final results', {
    heightCm: 180.08, activityLevel: 'very_active', goalType: 'maintenance',
  }, 80, [24.67, 1806, 3114, 3114]],
  ['extreme activity', { activityLevel: 'extremely_active' }, 80, [24.69, 1805, 3430, 2744]],
];

for (const [name, overrides, weight, [bmi, bmrKcalPerDay, maintenanceKcalPerDay, targetKcalPerDay]] of examples) {
  test(`H4 calculation for ${name}`, () => {
    assert.deepEqual(calculateHealthMetrics({ ...profile, ...overrides }, weight, now), {
      bmi, bmrKcalPerDay, maintenanceKcalPerDay, targetKcalPerDay,
    });
  });
}

test('the 18-year BMR threshold uses Istanbul midnight', () => {
  const adolescent = { ...profile, birthDate: '2008-11-19' };
  const beforeMidnight = new Date('2026-11-18T20:59:59.999Z');
  assert.equal(calculateHealthMetrics(adolescent, 80, beforeMidnight).bmi, 24.69);
  assert.equal(calculateHealthMetrics(adolescent, 80, beforeMidnight).bmrKcalPerDay, null);
  assert.equal(calculateHealthMetrics(adolescent, 80, now).bmrKcalPerDay, 1840);
});

test('a February 29 birthday advances on March 1 in a non-leap year', () => {
  const leapBirthday = { ...profile, birthDate: '2000-02-29' };
  assert.equal(calculateHealthMetrics(leapBirthday, 80, new Date('2025-02-28T20:59:59Z')).bmrKcalPerDay, 1810);
  assert.equal(calculateHealthMetrics(leapBirthday, 80, new Date('2025-02-28T21:00:00Z')).bmrKcalPerDay, 1805);
});

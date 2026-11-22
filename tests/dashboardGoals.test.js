import assert from "node:assert/strict";
import test from "node:test";
import { parseApiMeasurement, parsePositiveDecimal, validateWeightGoal, withUpdatedMeasurements } from "../src/services/dashboardGoals.js";

test("accepts Turkish and dot decimals and rejects invalid weight inputs", () => {
  assert.equal(parsePositiveDecimal(" 72,5 "), 72.5);
  assert.equal(parsePositiveDecimal("68.2"), 68.2);
  for (const input of ["", " ", "0", "-4", "abc", "1e2", "0x20", "1.2,3", "Infinity"]) {
    assert.ok(Number.isNaN(parsePositiveDecimal(input)), input);
  }
});

test("validates a goal against the newly entered current weight", () => {
  assert.equal(validateWeightGoal(80, 76, "lose"), "");
  assert.equal(validateWeightGoal(75, 76, "lose"), "validation.loseWeight");
  assert.equal(validateWeightGoal(75, 76, "maintain"), "validation.maintainWeight");
  assert.equal(validateWeightGoal(75, 75, "maintain"), "");
});

test("accepts the API measurement range and rejects excess precision", () => {
  assert.equal(parseApiMeasurement("0,01"), 0.01);
  assert.equal(parseApiMeasurement(" 999.99 "), 999.99);
  for (const input of ["0", "1000", "81.125", "-10", "1e2"]) {
    assert.ok(Number.isNaN(parseApiMeasurement(input)), input);
  }
});

test("refreshes BMI and classification while keeping the configured calorie baseline", () => {
  const profile = { weightKg: 72, heightCm: 175, maintenanceCaloriesKcal: 2300 };
  const updated = withUpdatedMeasurements(profile, 80);
  assert.equal(updated.weightKg, 80);
  assert.equal(updated.bmiKgPerM2.toFixed(1), "26.1");
  assert.equal(updated.bmiClassification, "Fazla kilolu");
  assert.equal(updated.maintenanceCaloriesKcal, 2300);
  assert.equal(profile.weightKg, 72);
});

test("refreshes BMI when height changes and uses both updated measurements", () => {
  const profile = { weightKg: 72, heightCm: 175, bmiKgPerM2: 23.5, bmrKcal: 1630 };
  const updated = withUpdatedMeasurements(profile, 72, 180.5);
  assert.equal(updated.heightCm, 180.5);
  assert.equal(updated.bmiKgPerM2.toFixed(1), "22.1");
  assert.equal(updated.bmrKcal, 1630);
  assert.equal(withUpdatedMeasurements(profile, 82, 180.5).bmiKgPerM2.toFixed(1), "25.2");
});

test("rejects out-of-range measurements before recalculating BMI", () => {
  const profile = { weightKg: 72, heightCm: 175, bmiKgPerM2: 23.5 };
  for (const heightCm of [0.01, 49.9, 250.1, 5000, NaN]) {
    assert.equal(withUpdatedMeasurements(profile, 72, heightCm), profile);
  }
  for (const weightKg of [0, 19.9, 500.1, Infinity]) {
    assert.equal(withUpdatedMeasurements(profile, weightKg, 175), profile);
    assert.equal(validateWeightGoal(weightKg, 72, "lose"), "validation.currentWeightRange");
    assert.equal(validateWeightGoal(72, weightKg, "lose"), "validation.targetWeightRange");
  }
  assert.equal(withUpdatedMeasurements(profile, 20, 50).heightCm, 50);
  assert.equal(withUpdatedMeasurements(profile, 500, 250).weightKg, 500);
});

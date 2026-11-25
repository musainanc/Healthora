import assert from "node:assert/strict";
import test from "node:test";
import { classifyBmi, parseApiMeasurement, parsePositiveDecimal } from "../src/services/dashboardGoals.js";

test("accepts Turkish and dot decimals and rejects invalid weight inputs", () => {
  assert.equal(parsePositiveDecimal(" 72,5 "), 72.5);
  assert.equal(parsePositiveDecimal("68.2"), 68.2);
  for (const input of ["", " ", "0", "-4", "abc", "1e2", "0x20", "1.2,3", "Infinity"]) {
    assert.ok(Number.isNaN(parsePositiveDecimal(input)), input);
  }
});

test("accepts the API measurement range and rejects excess precision", () => {
  assert.equal(parseApiMeasurement("0,01"), 0.01);
  assert.equal(parseApiMeasurement(" 999.99 "), 999.99);
  for (const input of ["0", "1000", "81.125", "-10", "1e2"]) {
    assert.ok(Number.isNaN(parseApiMeasurement(input)), input);
  }
});

test("classifies the server BMI at each category boundary and leaves missing values unclassified", () => {
  assert.equal(classifyBmi(18.49), "Düşük kilolu");
  assert.equal(classifyBmi(18.5), "Normal aralık");
  assert.equal(classifyBmi(24.99), "Normal aralık");
  assert.equal(classifyBmi(25), "Fazla kilolu");
  assert.equal(classifyBmi(29.99), "Fazla kilolu");
  assert.equal(classifyBmi(30), "Obezite aralığı");
  for (const bmi of [null, undefined, NaN, Infinity]) assert.equal(classifyBmi(bmi), null);
});

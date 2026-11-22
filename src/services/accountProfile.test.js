import { expect, test } from "vitest";
import { profileUpdate } from "./accountProfile";

test("applies only edited fields to the latest profile and preserves other dietary data", () => {
  const newest = {
    userId: "9007199254740993", goalType: "weight_gain", targetWeightKg: 90, activityLevel: "lightly_active",
    dietaryPreferences: { exclusions: ["peanuts"], allergies: ["milk"], note: "fixture" },
    goalStartedAt: "2026-01-01T00:00:00Z",
  };
  const result = profileUpdate(newest, { heightCm: 181, exclusions: ["soy"] });
  expect(result).toMatchObject({
    heightCm: 181, goalType: "weight_gain", targetWeightKg: 90, activityLevel: "lightly_active",
    dietaryPreferences: { exclusions: ["soy"], allergies: ["milk"], note: "fixture" },
  });
  expect(result).not.toHaveProperty("userId");
  expect(result).not.toHaveProperty("goalStartedAt");
  expect(newest.dietaryPreferences.exclusions).toEqual(["peanuts"]);
});

test("retains legacy preference arrays and structured entries when editing the food list", () => {
  const dietaryPreferences = [{ label: "legacy entry" }, "peanuts"];
  const profile = { dietaryPreferences };
  expect(profileUpdate(profile, { heightCm: 181 }).dietaryPreferences).toEqual(dietaryPreferences);
  expect(profileUpdate(profile, { exclusions: [] }).dietaryPreferences).toEqual([{ label: "legacy entry" }]);
});

test.each([
  [{ exclusions: ["soy"] }, {}],
  [{ exclusions: ["soy"], allergies: ["milk"], note: "fixture" }, { allergies: ["milk"], note: "fixture" }],
  [{ exclusions: [{ label: "legacy entry" }, "soy"] }, { exclusions: [{ label: "legacy entry" }] }],
  [["soy"], []],
])("clearing the last editable exclusion in %j saves %j", (dietaryPreferences, expected) => {
  expect(profileUpdate({ dietaryPreferences }, { exclusions: [] }).dietaryPreferences).toEqual(expected);
});

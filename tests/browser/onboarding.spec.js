import { emptyDashboard } from "../fixtures/dashboard-response.js";
import { expect, test } from "@playwright/test";

const userId = "9007199254740993";
const account = { id: userId, firebaseUid: "browser-test-account", displayName: "Synthetic Member" };
const credentials = { email: "onboarding@example.test", password: "SyntheticPassword123" };
const lookup = ["POST /auth/bootstrap", "GET /users/me", "GET /profile"];
const dashboardReads = ["GET /dashboard", "GET /weights"];

async function register(page) {
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByLabel("Display Name").fill(account.displayName);
  await page.getByLabel("Email", { exact: true }).fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByLabel("Confirm Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
}

async function installApi(page, {
  initialProfile = null, initialWeight = null, failFirstSave = false, failFirstLookup = false,
  failFirstWeightWrite = false, failFirstGoalWrite = false, failHistoryAfterDelete = false,
} = {}) {
  let profile = initialProfile;
  let measurements = initialWeight === null ? [] : [{
    id: "9007199254740994", userId, weightKg: initialWeight, measuredAt: "2020-02-29T12:00:00Z",
  }];
  const currentWeight = () => measurements.at(-1)?.weightKg ?? null;
  const weightWrites = [];
  const calls = [];
  const saves = [];
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    expect(request.headers().authorization).toBe("Bearer browser-test-token");
    const path = new URL(request.url()).pathname.replace("/api/v1", "");
    const call = `${request.method()} ${path}`;
    calls.push(call);

    switch (call) {
      case "POST /auth/bootstrap":
        return route.fulfill({ json: { userId } });
      case "GET /users/me":
        if (failFirstLookup) {
          failFirstLookup = false;
          return route.fulfill({ status: 500, json: { error: { code: "INTERNAL_ERROR" } } });
        }
        return route.fulfill({ json: { user: account } });
      case "PUT /profile": {
        const body = request.postDataJSON();
        saves.push(body);
        if (failFirstSave && saves.length === 1) {
          return route.fulfill({ status: 500, json: { error: { code: "INTERNAL_ERROR" } } });
        }
        profile = { ...body, userId };
        break;
      }
      case "GET /profile":
        break;
      case "PUT /profile/goal":
        if (failFirstGoalWrite) {
          failFirstGoalWrite = false;
          return route.fulfill({ status: 500, json: { error: { code: "INTERNAL_ERROR" } } });
        }
        profile = { ...profile, ...request.postDataJSON() };
        break;
      case "GET /weights":
        if (failHistoryAfterDelete && calls.includes("DELETE /weights/9007199254740995")) {
          failHistoryAfterDelete = false;
          return route.fulfill({ status: 503, json: { error: { code: "SERVICE_UNAVAILABLE" } } });
        }
        return route.fulfill({ json: { measurements, currentWeightKg: currentWeight() } });
      case "GET /dashboard":
        return route.fulfill({ json: {
          ...emptyDashboard(profile, "2026-11-23"),
          latestWeight: measurements.at(-1) ?? null,
          metrics: {
            currentWeightKg: currentWeight(), bmi: currentWeight() ? currentWeight() / (profile.heightCm / 100) ** 2 : null,
            bmrKcalPerDay: 1805, maintenanceKcalPerDay: 2166, targetKcalPerDay: profile.goalType ? 1916 : null,
          },
          goal: profile?.goalType ? { goalType: profile.goalType, targetWeightKg: profile.targetWeightKg } : null,
        } });
      case "POST /weights": {
        const body = request.postDataJSON();
        weightWrites.push(body);
        if (failFirstWeightWrite && weightWrites.length === 1) {
          return route.fulfill({ status: 422, json: { error: { code: "VALIDATION_FAILED" } } });
        }
        const weight = { id: "9007199254740995", userId, measuredAt: "2021-02-28T12:00:00Z", ...body };
        measurements = [...measurements, weight];
        return route.fulfill({ status: 201, json: { weight } });
      }
      case "PATCH /weights/9007199254740995": {
        const weight = { ...measurements.at(-1), ...request.postDataJSON() };
        measurements = [...measurements.slice(0, -1), weight];
        return route.fulfill({ json: { weight } });
      }
      case "DELETE /weights/9007199254740995":
        measurements = measurements.slice(0, -1);
        return route.fulfill({ json: { id: "9007199254740995" } });
      default:
        throw new Error(`Unexpected API call ${call}`);
    }

    return route.fulfill({ json: { profile, onboardingComplete: Boolean(profile), currentWeightKg: currentWeight() } });
  });
  return { calls, saves, weightWrites, updateProfile: (fields) => { profile = { ...profile, ...fields }; } };
}

test("saved profile, goal and weight changes survive a reload, with feedback for rejected writes", async ({ page }) => {
  const { weightWrites, saves, updateProfile } = await installApi(page, {
    initialProfile: {
      userId, birthDate: "2000-02-29", heightCm: 180, activityLevel: "sedentary", sexForCalculation: "male",
      goalType: "maintenance", targetWeightKg: 80, dietaryPreferences: { exclusions: ["peanuts"], note: "fixture" },
    },
    initialWeight: 80,
    failFirstWeightWrite: true,
    failFirstGoalWrite: true,
    failHistoryAfterDelete: true,
  });
  await page.goto("/");
  await register(page);
  await expect(page.getByRole("article").filter({ hasText: "Basal metabolic rate" })).toContainText("1,805");
  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
  const targetWeight = page.getByLabel("Target weight (kg)");
  await expect(targetWeight).toHaveValue("80");
  updateProfile({
    goalType: "weight_gain", targetWeightKg: 90, activityLevel: "lightly_active",
    dietaryPreferences: { exclusions: ["peanuts"], note: "updated in another tab" },
  });
  await page.getByLabel("Height (cm)", { exact: true }).fill("181");
  await page.getByLabel("Excluded foods").fill("peanuts\nsoy");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  expect(saves[0]).toMatchObject({
    heightCm: 181, goalType: "weight_gain", targetWeightKg: 90, activityLevel: "lightly_active",
    dietaryPreferences: { exclusions: ["peanuts", "soy"], note: "updated in another tab" },
  });
  await expect(page.getByLabel("Activity level")).toHaveValue("lightly_active");
  await expect(targetWeight).toHaveValue("90");

  const weight = page.getByLabel("Measurement (kg)", { exact: true });
  const measuredAt = page.getByLabel("Measurement date and time", { exact: true });
  const add = page.getByRole("button", { name: "Add weight" });
  await weight.fill("87.555");
  await add.click();
  await expect(page.getByText("Enter a weight between 0.01 and 999.99 kg with at most two decimal places.")).toBeVisible();
  expect(weightWrites).toHaveLength(0);
  await weight.fill("87,5");
  await measuredAt.fill("2021-03-01T10:30");
  await add.click();
  await expect(page.getByText("The weight change could not be saved.")).toBeVisible();
  await expect(page.getByText("Weight added.")).toHaveCount(0);
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
  await add.click();
  await expect(page.getByText("Weight added.")).toBeVisible();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("87.5");

  const row = page.getByRole("row").filter({ hasText: "87.5" });
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(measuredAt).toHaveValue("2021-03-01T10:30");
  await weight.fill("86");
  await measuredAt.fill("2021-03-02T11:00");
  await page.getByRole("button", { name: "Save weight edit" }).click();
  await expect(page.getByText("Weight updated.")).toBeVisible();
  await page.getByRole("radio", { name: /Lose Weight/i }).check();
  await page.getByLabel("Target weight (kg)").fill("78");
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(page.getByText("The goal could not be saved.")).toBeVisible();
  await expect(page.getByText("Goal saved.")).toHaveCount(0);
  await expect(page.getByLabel("Target weight (kg)")).toHaveValue("78");
  await page.getByRole("button", { name: "Save goal" }).click();
  await expect(page.getByText("Goal saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Height (cm)", { exact: true })).toHaveValue("181");
  await expect(page.getByLabel("Excluded foods")).toHaveValue("peanuts\nsoy");
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("86");
  await expect(page.getByLabel("Target weight (kg)")).toHaveValue("78");
  await expect(page.getByRole("radio", { name: /Lose Weight/i })).toBeChecked();
  await page.getByRole("row").filter({ hasText: "86" }).getByRole("button", { name: "Edit" }).click();
  await expect(measuredAt).toHaveValue("2021-03-02T11:00");
  await page.getByRole("button", { name: "Cancel" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("row").filter({ hasText: "86" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Weight deleted.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "86" })).toHaveCount(0);
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
  await expect(add).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveText("Your weight history could not be loaded.");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(add).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
  await expect(page.getByRole("row").filter({ hasText: "86" })).toHaveCount(0);
});

test("a new account saves its profile before reaching the dashboard and can sign back in", async ({ page }) => {
  const { calls, saves } = await installApi(page, { failFirstSave: true });
  await page.goto("/");
  await register(page);
  const onboarding = page.getByRole("heading", { name: "Complete your health profile" });
  const dashboard = page.getByRole("heading", { name: "Hello, Synthetic Member" });
  const height = page.getByLabel("Height (cm)", { exact: true });
  const save = page.getByRole("button", { name: "Save profile" });
  await expect(onboarding).toBeVisible();
  expect(calls).toEqual(lookup);

  await page.getByLabel("Date of birth").fill("2000-02-29");
  await page.getByLabel("Activity level").selectOption("moderately_active");
  await height.fill("172,555");
  await save.click();
  await expect(page.getByRole("alert")).toContainText("at most two decimal places");
  expect(saves).toHaveLength(0);

  await height.fill("172,55");
  await save.click();
  await expect(page.getByRole("alert")).toHaveText("Your health profile could not be saved. Please try again.");
  await expect(onboarding).toBeVisible();
  await expect(dashboard).toHaveCount(0);
  await expect(height).toHaveValue("172,55");

  await save.click();
  await expect(dashboard).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  expect(saves).toEqual(Array.from({ length: 2 }, () => ({
    birthDate: "2000-02-29", heightCm: 172.55, activityLevel: "moderately_active", sexForCalculation: null,
  })));

  await page.getByRole("button", { name: "Log Out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await expect(dashboard).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByRole("textbox", { name: "Height (cm)" })).toHaveValue("172.55");
  expect(calls).toEqual([...lookup, "GET /profile", "PUT /profile", "GET /profile", "PUT /profile", ...dashboardReads, ...lookup, ...dashboardReads]);
});

test("an existing partial profile can be completed without clearing its goal or dietary preferences", async ({ page }) => {
  const existingFields = {
    birthDate: "1999-09-01", heightCm: 180, activityLevel: null, sexForCalculation: "female",
    goalType: "weight_loss", targetWeightKg: 75, dietaryPreferences: { exclusions: ["peanuts"] },
  };
  const { calls, saves, updateProfile } = await installApi(page, {
    initialProfile: { userId, ...existingFields }, initialWeight: 80, failFirstLookup: true,
  });
  await page.goto("/");
  await register(page);
  await expect(page.getByRole("alert")).toHaveText("Your health profile could not be loaded.");
  expect(calls).toEqual(lookup.slice(0, 2));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Complete your health profile" })).toBeVisible();
  await expect(page.getByLabel("Date of birth")).toHaveValue(existingFields.birthDate);
  await expect(page.getByLabel("Height (cm)", { exact: true })).toHaveValue("180");
  await expect(page.getByLabel("Sex for calorie calculations (optional)")).toHaveValue("female");

  const otherTabEdits = { heightCm: 182, goalType: "weight_gain", targetWeightKg: 85 };
  updateProfile(otherTabEdits);
  await page.getByLabel("Activity level").selectOption("lightly_active");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Synthetic Member" })).toBeVisible();
  const bmi = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Body mass index" }) });
  await expect(bmi).toContainText("24.2");
  expect(saves).toEqual([{ ...existingFields, ...otherTabEdits, activityLevel: "lightly_active" }]);
  expect(calls).toEqual([...lookup.slice(0, 2), ...lookup, "GET /profile", "PUT /profile", ...dashboardReads]);
  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
});

test("clearing the last excluded food saves no exclusion and stays empty after a reload", async ({ page }) => {
  const { calls, saves } = await installApi(page, {
    initialProfile: {
      userId, birthDate: "2000-02-29", heightCm: 180, activityLevel: "sedentary",
      dietaryPreferences: { exclusions: ["soy"] },
    },
  });
  await page.goto("/");
  await register(page);
  await page.getByRole("link", { name: "My Goal" }).click();

  const exclusions = page.getByLabel("Excluded foods");
  await expect(exclusions).toHaveValue("soy");
  await exclusions.clear();
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0].dietaryPreferences).toEqual({});

  const beforeReload = calls.length;
  await page.reload();
  await expect(exclusions).toBeVisible();
  await expect(exclusions).toHaveValue("");
  expect(calls.slice(beforeReload)).toContain("GET /profile");
});

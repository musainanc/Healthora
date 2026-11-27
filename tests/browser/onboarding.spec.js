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

async function openProfileDialog(page) {
  await page.getByRole("button", { name: `Open the account menu for ${account.displayName}` }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  return page.getByRole("dialog", { name: "Edit profile" });
}

test("weight, goal and profile changes survive a reload, with feedback for rejected writes", async ({ page }) => {
  const { weightWrites, saves, updateProfile } = await installApi(page, {
    initialProfile: {
      userId, birthDate: "2000-02-29", heightCm: 180, activityLevel: "sedentary", sexForCalculation: "male",
      goalType: "maintenance", targetWeightKg: 80, dietaryPreferences: { exclusions: ["peanuts"], note: "fixture" },
    },
    initialWeight: 80,
    failFirstWeightWrite: true,
    failFirstSave: true,
    failHistoryAfterDelete: true,
  });
  await page.goto("/");
  await register(page);
  await expect(page.getByRole("article").filter({ hasText: "Basal metabolic rate" })).toContainText("1,805");
  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  const current = page.getByRole("region", { name: "Current weight" });
  await expect(current.locator(".weight-current-value")).toHaveText("80 kg");

  // A measurement is typed straight into My Goal; the time defaults to now.
  const weight = page.getByRole("textbox", { name: "Measurement (kg)" });
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(weight).toHaveAttribute("placeholder", "80");
  await weight.fill("87.555");
  await save.click();
  await expect(page.getByText("Enter a weight between 0.01 and 999.99 kg with at most two decimal places.")).toBeVisible();
  expect(weightWrites).toHaveLength(0);
  await weight.fill("87,5");
  await page.getByRole("button", { name: "Change the measurement time" }).click();
  const measuredAt = page.getByLabel("Measurement date and time", { exact: true });
  await measuredAt.fill("2021-03-01T10:30");
  await save.click();
  await expect(page.getByText("The weight change could not be saved.")).toBeVisible();
  await expect(current.locator(".weight-current-value")).toHaveText("80 kg");
  await save.click();
  await expect(page.getByText("Weight added.")).toBeVisible();
  await expect(current.locator(".weight-current-value")).toHaveText("87.5 kg");

  const latest = page.getByRole("listitem").filter({ hasText: "87.5 kg" });
  await latest.getByRole("button", { name: /Edit the measurement from/ }).click();
  await expect(measuredAt).toHaveValue("2021-03-01T10:30");
  await weight.fill("86");
  await measuredAt.fill("2021-03-02T11:00");
  await page.getByRole("button", { name: "Save weight edit" }).click();
  await expect(page.getByText("Weight updated.")).toBeVisible();

  // Profile and goal changes go through the dialog and keep fields saved elsewhere.
  updateProfile({ activityLevel: "lightly_active", dietaryPreferences: { exclusions: ["peanuts"], note: "updated in another tab" } });
  let dialog = await openProfileDialog(page);
  await dialog.getByLabel("Height (cm)").fill("181");
  await dialog.getByRole("radio", { name: /Lose weight/ }).check();
  await dialog.getByLabel("Target weight (kg)").fill("78");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Your changes could not be saved. Please try again.");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Your profile has been updated.")).toBeVisible();
  expect(saves.at(-1)).toMatchObject({
    heightCm: 181, goalType: "weight_loss", targetWeightKg: 78, activityLevel: "lightly_active",
    dietaryPreferences: { exclusions: ["peanuts"], note: "updated in another tab" },
  });
  await expect(page.getByRole("button", { name: /Goal: Lose weight/ })).toBeVisible();

  await page.reload();
  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  await expect(current.locator(".weight-current-value")).toHaveText("86 kg");
  await expect(current.locator(".weight-target-value")).toHaveText("78 kg");
  dialog = await openProfileDialog(page);
  await expect(dialog.getByLabel("Height (cm)")).toHaveValue("181");
  await expect(dialog.getByLabel("Activity level")).toHaveValue("lightly_active");
  await expect(dialog.getByRole("radio", { name: /Lose weight/ })).toBeChecked();
  await expect(dialog.getByLabel("Excluded foods")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  page.once("dialog", (confirm) => confirm.accept());
  await page.getByRole("listitem").filter({ hasText: "86 kg" }).getByRole("button", { name: /Delete the measurement from/ }).click();
  await expect(page.getByText("Weight deleted.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "86 kg" })).toHaveCount(0);
  await expect(current.locator(".weight-current-value")).toHaveText("80 kg");
  await expect(save).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveText("Your weight history could not be loaded.");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(save).toBeEnabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a new account answers sign-up steps 2 and 3 before reaching the dashboard and can sign back in", async ({ page }) => {
  const { calls, saves, weightWrites } = await installApi(page, { failFirstSave: true });
  await page.goto("/");
  await expect(page.getByLabel("Language")).toHaveCount(0);
  await register(page);
  const onboarding = page.getByRole("heading", { name: "Complete your health profile" });
  const dashboard = page.getByRole("heading", { name: "Hello, Synthetic Member" });
  const height = page.getByLabel("Height (cm)", { exact: true });
  const next = page.getByRole("button", { name: "Continue" });
  await expect(onboarding).toBeVisible();
  await expect(page.getByText("Step 2 of 3")).toBeVisible();
  await expect(page.getByLabel("Language")).toHaveCount(0);
  expect(calls).toEqual(lookup);

  await page.getByLabel("Date of birth").fill("2000-02-29");
  await page.getByRole("radio", { name: "Female" }).check();
  await page.getByLabel("Weight (kg)").fill("64");
  await page.getByRole("radio", { name: /Moderately active/ }).check();
  await height.fill("172,555");
  await next.click();
  await expect(page.getByRole("alert")).toContainText("at most two decimal places");
  await height.fill("172,55");
  await next.click();

  await expect(page.getByRole("heading", { name: "What is your goal?" })).toBeVisible();
  await page.getByRole("radio", { name: /Maintain weight/ }).check();
  await expect(page.getByLabel("Target weight (kg)")).toHaveCount(0);
  const finish = page.getByRole("button", { name: "Get started" });
  await finish.click();
  await expect(page.getByRole("alert")).toHaveText("Your health profile could not be saved. Please try again.");
  await expect(dashboard).toHaveCount(0);
  await finish.click();
  await expect(dashboard).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  expect(weightWrites).toEqual([{ weightKg: 64 }]);
  expect(saves).toEqual(Array.from({ length: 2 }, () => ({
    birthDate: "2000-02-29", heightCm: 172.55, activityLevel: "moderately_active", sexForCalculation: "female",
    goalType: "maintenance", targetWeightKg: null,
  })));

  await page.getByRole("button", { name: "Open the account menu for Synthetic Member" }).click();
  await page.getByRole("button", { name: "Log Out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await expect(dashboard).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  const dialog = await openProfileDialog(page);
  await expect(dialog.getByLabel("Height (cm)")).toHaveValue("172.55");
  await expect(dialog.getByLabel("Current weight (kg)")).toHaveValue("64");
  expect(calls).toEqual([
    ...lookup, "POST /weights", "GET /profile", "PUT /profile", "GET /profile", "PUT /profile", ...dashboardReads,
    ...lookup, ...dashboardReads,
  ]);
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
  await expect(page.getByRole("radio", { name: "Female" })).toBeChecked();
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("80");

  const otherTabEdits = { heightCm: 182, goalType: "weight_gain", targetWeightKg: 85 };
  updateProfile(otherTabEdits);
  await page.getByRole("radio", { name: /Lightly active/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("radio", { name: /Lose weight/ })).toBeChecked();
  await expect(page.getByLabel("Target weight (kg)")).toHaveValue("75");
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Synthetic Member" })).toBeVisible();
  await expect(page.getByRole("article").filter({ hasText: "Body mass index" })).toContainText("24.2");
  expect(saves).toEqual([{ ...existingFields, ...otherTabEdits, activityLevel: "lightly_active" }]);
  expect(calls).toEqual([...lookup.slice(0, 2), ...lookup, "GET /profile", "PUT /profile", ...dashboardReads]);
  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  await expect(page.getByRole("region", { name: "Current weight" }).locator(".weight-current-value")).toHaveText("80 kg");
});

test("editing the profile keeps saved food exclusions that are no longer shown", async ({ page }) => {
  const { saves } = await installApi(page, {
    initialProfile: {
      userId, birthDate: "2000-02-29", heightCm: 180, activityLevel: "sedentary", sexForCalculation: "male",
      dietaryPreferences: { exclusions: ["soy"] },
    },
  });
  await page.goto("/");
  await register(page);
  const dialog = await openProfileDialog(page);
  await expect(dialog.getByLabel("Excluded foods")).toHaveCount(0);
  await dialog.getByLabel("Height (cm)").fill("179");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Your profile has been updated.")).toBeVisible();
  expect(saves).toHaveLength(1);
  expect(saves[0]).toMatchObject({ heightCm: 179, dietaryPreferences: { exclusions: ["soy"] } });
});

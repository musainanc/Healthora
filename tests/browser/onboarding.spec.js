import { expect, test } from "@playwright/test";

const userId = "9007199254740993";
const account = { id: userId, firebaseUid: "browser-test-account", displayName: "Synthetic Member" };
const credentials = { email: "onboarding@example.test", password: "SyntheticPassword123" };
const lookup = ["POST /auth/bootstrap", "GET /users/me", "GET /profile"];

async function register(page) {
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByLabel("Display Name").fill(account.displayName);
  await page.getByLabel("Email", { exact: true }).fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByLabel("Confirm Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
}

async function installApi(page, { initialProfile = null, initialWeight = null, failFirstSave = false, failFirstLookup = false } = {}) {
  let profile = initialProfile;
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
      default:
        throw new Error(`Unexpected API call ${call}`);
    }

    return route.fulfill({ json: { profile, onboardingComplete: Boolean(profile), currentWeightKg: initialWeight } });
  });
  return { calls, saves };
}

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
  expect(calls).toEqual([...lookup, "PUT /profile", "PUT /profile", ...lookup]);
});

test("an existing partial profile can be completed without clearing its goal or dietary preferences", async ({ page }) => {
  const existingFields = {
    birthDate: "1999-09-01", heightCm: 180, activityLevel: null, sexForCalculation: "female",
    goalType: "weight_loss", targetWeightKg: 75, dietaryPreferences: { exclusions: ["peanuts"] },
  };
  const { calls, saves } = await installApi(page, {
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

  await page.getByLabel("Activity level").selectOption("lightly_active");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("heading", { name: "Hello, Synthetic Member" })).toBeVisible();
  const bmi = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Body mass index" }) });
  await expect(bmi).toContainText("24.7");
  expect(saves).toEqual([{ ...existingFields, activityLevel: "lightly_active" }]);
  expect(calls).toEqual([...lookup.slice(0, 2), ...lookup, "PUT /profile"]);
  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("80");
});

import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";

function apiResponse(page, method, path) {
  return page.waitForResponse((response) => {
    return response.request().method() === method && new URL(response.url()).pathname === "/api/v1" + path;
  });
}

async function fillCredentials(page, account) {
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
}

test("a visitor without a session cannot open the protected dashboard", async ({ page }) => {
  const response = await page.goto("/#dashboard-main");
  expect(response.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Start your healthier life with small steps" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
  expect((await page.request.get("/api/v1/profile")).status()).toBe(401);

  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
});

test("a synthetic account completes onboarding and reloads its saved profile", async ({ page, account }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByLabel("Display Name").fill(account.displayName);
  await fillCredentials(page, account);
  await page.getByLabel("Confirm Password").fill(account.password);

  const bootstrap = apiResponse(page, "POST", "/auth/bootstrap");
  const me = apiResponse(page, "GET", "/users/me");
  const firstProfile = apiResponse(page, "GET", "/profile");
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();

  const onboarding = page.getByRole("heading", { name: "Complete your health profile" });
  const dashboard = page.getByRole("heading", { name: "Hello, " + account.displayName });
  await expect(onboarding).toBeVisible();
  await expect(dashboard).toHaveCount(0);
  const bootstrapResponse = await bootstrap;
  const meResponse = await me;
  const initialResponse = await firstProfile;
  expect([bootstrapResponse.status(), meResponse.status(), initialResponse.status()]).toEqual([200, 200, 200]);
  const { userId } = await bootstrapResponse.json();
  expect((await meResponse.json()).user.id).toBe(userId);
  expect(await initialResponse.json()).toEqual({
    profile: null, onboardingComplete: false, currentWeightKg: null,
  });

  await page.getByLabel("Date of birth").fill("2000-02-29");
  await page.getByLabel("Height (cm)", { exact: true }).fill("172.55");
  await page.getByLabel("Activity level").selectOption("moderately_active");
  const saved = apiResponse(page, "PUT", "/profile");
  await page.getByRole("button", { name: "Save profile" }).click();
  expect((await saved).status()).toBe(200);
  await expect(dashboard).toBeVisible();

  const reloaded = apiResponse(page, "GET", "/profile");
  await page.reload();
  const reloadedResponse = await reloaded;
  expect(reloadedResponse.status()).toBe(200);
  expect(await reloadedResponse.json()).toMatchObject({
    onboardingComplete: true,
    profile: { userId, birthDate: "2000-02-29", heightCm: 172.55, activityLevel: "moderately_active" },
  });
  await expect(dashboard).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByRole("textbox", { name: "Height (cm)" })).toHaveValue("172.55");

  await page.getByRole("button", { name: "Log Out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  await fillCredentials(page, account);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await expect(page.getByRole("link", { name: "My Goal" })).toBeVisible();
  await expect(onboarding).toHaveCount(0);
});

test("the local AI fixture returns a deterministic response", async ({ request }) => {
  for (const prompt of ["Synthetic question one", "Synthetic question two"]) {
    const response = await request.post("/__e2e/ai/chat", { data: { prompt } });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ text: "Synthetic wellness response.", sources: [] });
  }
});

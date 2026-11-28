import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";
import { openAccountMenu } from "./support/onboarding.js";

const overviewView = (page) => page.locator('[data-dashboard-view="dashboard-main"]');

async function openAccount(page, { email, displayName }) {
  const uid = fixtureUid(email);
  const headers = { Authorization: "Bearer " + fixtureToken(uid) };
  expect((await page.request.post("/api/v1/auth/bootstrap", { headers })).ok()).toBeTruthy();
  expect((await page.request.put("/api/v1/profile", {
    headers,
    data: { birthDate: "2000-02-29", heightCm: 180, activityLevel: "sedentary", sexForCalculation: "male" },
  })).ok()).toBeTruthy();
  await page.addInitScript((identity) => {
    sessionStorage.setItem("healthora.e2e.account", JSON.stringify(identity));
    sessionStorage.setItem("healthora.e2e.active", "true");
  }, { uid, email, displayName });
  return headers;
}

test("dashboard renders the owned API snapshot and refreshes it after check-in and browser reload", async ({ page, account }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const headers = await openAccount(page, account);
  await page.goto("/");
  const overview = overviewView(page);
  await expect(overview.getByText("No weight measurement yet.")).toBeVisible();
  await expect(overview.getByText("No active nutrition plan.")).toBeVisible();
  await expect(overview.getByText("Set a goal to see your target")).toBeVisible();
  await expect(overview.getByText("No meal plan for this day.")).toBeVisible();

  expect((await page.request.post("/api/v1/weights", { headers, data: { weightKg: 83.25 } })).status()).toBe(201);
  expect((await page.request.put("/api/v1/profile/goal", {
    headers, data: { goalType: "weight_loss", targetWeightKg: 76.5 },
  })).ok()).toBeTruthy();
  const saved = await page.request.post("/api/v1/plans", {
    headers,
    data: {
      clientRequestId: "dashboard-overview",
      plan: {
        title: "Synthetic dashboard plan",
        days: Array.from({ length: 21 }, (_, index) => ({
          dayNumber: index + 1, calorieTargetKcal: 1850, proteinTargetG: 105,
          meals: [{
            mealType: "breakfast", title: "Synthetic oat bowl", portionDescription: "1 bowl",
            caloriesKcal: 450, proteinG: 18, carbsG: 38, fatG: 0,
          }],
        })),
      },
    },
  });
  expect(saved.status()).toBe(201);
  const { plan } = await saved.json();

  const snapshotResponse = page.waitForResponse("**/api/v1/dashboard");
  await page.reload();
  const response = await snapshotResponse;
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect((await response.json()).activePlan).toBeNull();
  await page.getByRole("link", { name: "Nutrition Plans", exact: true }).click();
  await page.getByRole("button", { name: "Open Synthetic dashboard plan" }).click();
  const afterActivation = page.waitForResponse("**/api/v1/dashboard");
  await page.getByRole("button", { name: "Activate Plan" }).click();
  expect(await (await afterActivation).json()).toMatchObject({
    activePlan: { id: plan.id },
    adherence: { todayStatus: "unanswered" },
  });
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  const meals = page.getByRole("region", { name: "Today’s meals" });
  await expect(meals).toContainText(plan.title + " · Day 1 of 21");
  await expect(page.getByRole("article", { name: "Current weight" })).toContainText("83.25 kg");
  await expect(page.getByRole("article").filter({ hasText: "Body mass index" })).toContainText("25.7");
  for (const value of ["Synthetic oat bowl", "1 bowl", "1,850 kcal", "105 g", "450 kcal", "18 g"]) {
    await expect(meals.getByText(value, { exact: true })).toBeVisible();
  }
  // With one meal, the day's carbs and fat equal the meal's values.
  await expect(meals.getByText("38 g", { exact: true })).toHaveCount(2);
  await expect(meals.getByText("0 g", { exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole("link", { name: /Today's check-in/ }).click();
  await expect(page.getByRole("link", { name: "My Goal", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("region", { name: "Current weight" })).toContainText("76.5 kg");
  const afterCheckIn = page.waitForResponse("**/api/v1/dashboard");
  await page.getByRole("button", { name: "Yes, I did" }).click();
  expect((await afterCheckIn).ok()).toBeTruthy();
  await expect(page.getByRole("button", { name: "Yes, I did" })).toHaveAttribute("aria-pressed", "true");
  const cycle = page.getByRole("region", { name: "Current 21-day cycle" });
  await expect(cycle.getByRole("listitem")).toHaveCount(21);
  await expect(cycle.getByRole("listitem").first()).toHaveAttribute("data-status", "yes");
  await expect(cycle.getByRole("listitem").last()).toHaveAttribute("data-status", "upcoming");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  const checkIn = page.getByRole("link", { name: /Today's check-in/ });
  await expect(checkIn.getByText("Yes", { exact: true })).toBeVisible();
  await expect(checkIn.getByText("Current streak: 1 day")).toBeVisible();
  await page.reload();
  await expect(checkIn.getByText("Yes", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await expect(meals.getByText("Synthetic oat bowl")).toBeVisible();

  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.getByRole("link", { name: "Daily check-in: Yes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "No", exact: true })).toHaveCount(0);
  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  const afterCorrection = page.waitForResponse("**/api/v1/dashboard");
  await page.getByRole("button", { name: "No, I didn't" }).click();
  expect((await afterCorrection).ok()).toBeTruthy();
  await expect(cycle.getByRole("listitem").first()).toHaveAttribute("data-status", "no");
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await expect(checkIn.getByText("Current streak: 0 days")).toBeVisible();
});

test("mobile weight chart shows only measured Istanbul dates and uses the latest reading on each day", async ({ page, account }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const headers = await openAccount(page, account);
  const addWeight = async (weightKg, measuredAt) => {
    expect((await page.request.post("/api/v1/weights", { headers, data: { weightKg, measuredAt } })).status()).toBe(201);
  };
  await page.goto("/#weight-goal");
  const history = page.getByRole("region", { name: "Weight history" });
  await expect(history.getByText("Record a measurement to see your trend.")).toBeVisible();

  await addWeight(84.25, "2020-01-01T21:00:00Z");
  expect((await page.request.put("/api/v1/profile/goal", {
    headers, data: { goalType: "weight_loss", targetWeightKg: 77.5 },
  })).ok()).toBeTruthy();
  await addWeight(83.25, "2020-01-02T12:00:00Z");
  await addWeight(82.75, "2020-01-06T12:00:00Z");
  await page.reload();

  const card = page.getByRole("region", { name: "Current weight" });
  await expect(card.locator(".weight-current-value")).toHaveText("82.75 kg");
  await expect(card.locator(".weight-target-value")).toHaveText("77.5 kg");
  await expect(card).toContainText("Start 84.25 kg");
  await expect(history).toContainText("Target 77.5 kg");
  const chart = history.locator(".weight-chart-values");
  const values = chart.getByText("Show daily chart values");
  await values.focus();
  await page.keyboard.press("Enter");
  const points = chart.getByRole("listitem");
  await expect(points).toHaveCount(2);
  await expect(points.first()).toContainText("January 2, 2020");
  await expect(points.first()).toContainText("83.25 kg");
  await expect(points.last()).toContainText("January 6, 2020");

  await openAccountMenu(page);
  await page.getByRole("button", { name: "Türkçe" }).click();
  await page.keyboard.press("Escape");
  const translated = page.getByRole("region", { name: "Kilo geçmişi" }).locator(".weight-chart-values");
  await expect(translated.getByRole("listitem").first()).toContainText("2 Ocak 2020");
  await expect(translated.getByRole("listitem").first()).toContainText("83,25 kg");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("refresh updates historical chart points changed in another session with the latest weight unchanged", async ({ page, request, account }) => {
  await page.clock.setFixedTime(new Date("2026-11-23T20:59:00Z"));
  const headers = await openAccount(page, account);
  const addWeight = async (weightKg, measuredAt) => {
    const response = await page.request.post("/api/v1/weights", { headers, data: { weightKg, measuredAt } });
    expect(response.status()).toBe(201);
    return (await response.json()).weight;
  };
  const edited = await addWeight(85, "2020-01-02T12:00:00Z");
  const removed = await addWeight(84, "2020-01-03T12:00:00Z");
  const latest = await addWeight(82, "2020-01-06T12:00:00Z");
  await page.goto("/#weight-goal");
  const chart = page.getByRole("region", { name: "Weight history" }).locator(".weight-chart-values");
  await chart.getByText("Show daily chart values").click();
  const points = chart.getByRole("listitem");
  await expect(points).toHaveCount(3);
  await expect(points.first()).toContainText("85 kg");
  await expect(points.nth(1)).toContainText("January 3, 2020");

  // The request fixture uses a separate API session from the dashboard's browser context.
  expect((await request.patch(`/api/v1/weights/${edited.id}`, { headers, data: { weightKg: 83 } })).status()).toBe(200);
  expect((await request.delete(`/api/v1/weights/${removed.id}`, { headers })).status()).toBe(200);

  const refreshed = page.waitForResponse("**/api/v1/dashboard");
  await page.clock.setFixedTime(new Date("2026-11-23T21:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  expect(await (await refreshed).json()).toMatchObject({ latestWeight: latest });
  await expect(points).toHaveCount(2);
  await expect(points.first()).toContainText("January 2, 2020");
  await expect(points.first()).toContainText("83 kg");
  await expect(points.last()).toContainText("January 6, 2020");
  await expect(points.last()).toContainText("82 kg");
});

test("dashboard distinguishes temporary unavailability from an expired session", async ({ page, account }) => {
  await openAccount(page, account);
  await page.route("**/api/v1/dashboard", (route) => route.fulfill({
    status: 503, json: { error: { code: "SERVICE_UNAVAILABLE" } },
  }), { times: 1 });
  await page.goto("/");
  await expect(page.getByRole("alert")).toHaveText("Your dashboard data could not be loaded.");
  await expect(page.getByText("No weight measurement yet.")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(overviewView(page).getByText("No weight measurement yet.")).toBeVisible();

  let unauthorizedReads = 0;
  await page.route("**/api/v1/dashboard", (route) => {
    unauthorizedReads += 1;
    return route.fulfill({ status: 401, json: { error: { code: "UNAUTHORIZED" } } });
  });
  await page.reload();
  await expect(page.getByRole("alert")).toHaveText("Your session could not be verified. Please sign in again.");
  await expect(page.getByText("No weight measurement yet.")).toHaveCount(0);
  await openAccountMenu(page);
  await expect(page.getByRole("button", { name: "Log Out" })).toBeVisible();
  expect(unauthorizedReads).toBe(2);
});

test("a dashboard refresh failure and retry preserve the open assistant draft", async ({ page, account }) => {
  await page.clock.setFixedTime(new Date("2026-11-23T20:59:00Z"));
  const headers = await openAccount(page, account);
  expect((await page.request.post("/api/v1/ai/conversations", {
    headers, data: { title: "Synthetic draft conversation" },
  })).status()).toBe(201);
  await page.goto("/");
  await expect(overviewView(page).getByText("No weight measurement yet.")).toBeVisible();
  await page.getByRole("link", { name: "AI Assistant", exact: true }).click();
  const assistant = page.getByRole("region", { name: "AI Assistant" });
  const composer = assistant.getByRole("textbox", { name: "Message" });
  const draft = "Synthetic unsent meal question";
  await composer.fill(draft);
  await expect(composer).toHaveValue(draft);

  await page.route("**/api/v1/dashboard", (route) => route.fulfill({
    status: 503, json: { error: { code: "SERVICE_UNAVAILABLE" } },
  }), { times: 1 });
  await page.clock.setFixedTime(new Date("2026-11-23T21:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(assistant).toBeVisible({ timeout: 2_000 });
  await expect(composer).toHaveValue(draft);
  await expect(alert).toHaveText("Dashboard cards could not be refreshed. Showing the last loaded data.");

  const gate = Promise.withResolvers();
  await page.route("**/api/v1/dashboard", async (route) => {
    await gate.promise;
    await route.continue();
  }, { times: 1 });
  const retry = page.getByRole("button", { name: "Try again" });
  const reloaded = page.waitForResponse("**/api/v1/dashboard");
  try {
    await retry.click();
    await expect(retry).toBeDisabled();
    await expect(assistant).toBeVisible();
    await expect(composer).toHaveValue(draft);
  } finally {
    gate.resolve();
  }
  expect((await reloaded).status()).toBe(200);
  await expect(alert).toHaveCount(0);
  await expect(assistant).toBeVisible();
  await expect(composer).toHaveValue(draft);
});

import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";
import { openAccountMenu } from "./support/onboarding.js";

async function openNutritionPlans(page, account) {
  const uid = fixtureUid(account.email);
  const headers = { Authorization: "Bearer " + fixtureToken(uid) };
  expect((await page.request.post("/api/v1/auth/bootstrap", { headers })).ok()).toBeTruthy();
  expect((await page.request.put("/api/v1/profile", {
    headers, data: { birthDate: "2000-02-29", heightCm: 172, activityLevel: "moderately_active" },
  })).ok()).toBeTruthy();
  await page.addInitScript(({ uid, email, displayName }) => {
    sessionStorage.setItem("healthora.e2e.account", JSON.stringify({ uid, email, displayName }));
    sessionStorage.setItem("healthora.e2e.active", "true");
  }, { uid, email: account.email, displayName: account.displayName });
  await page.goto("/#nutrition-plans");
  return headers;
}

async function createPlan(page, name) {
  await page.getByRole("textbox", { name: "Plan name" }).fill(name);
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeFocused();
}

test("reviews a named plan before an explicit save and separate activation", async ({ page, account }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const headers = await openNutritionPlans(page, account);

  const approve = page.getByRole("checkbox", { name: /approve saving/ });
  const save = page.getByRole("button", { name: "Save Plan" });
  const activate = page.getByRole("button", { name: "Activate Plan" });
  const back = page.getByRole("button", { name: "Plans", exact: true });
  const list = async () => (await page.request.get("/api/v1/plans", { headers })).json();

  await expect(page.getByText("You have no saved plans yet.")).toBeVisible();
  await expect(page.getByLabel("Dietary preference for this preview")).toHaveCount(0);
  await createPlan(page, "First synthetic plan");
  await expect(page.getByText("Portion · 1 bowl").first()).toBeVisible();
  await expect(page.getByText("0 g").first()).toBeVisible();
  await expect(page.getByRole("textbox", { name: "What should change?" })).toHaveCount(0);
  await page.getByRole("button", { name: "Week 3" }).click();
  await page.getByRole("button", { name: /^Day 21/ }).click();
  await expect(page.getByRole("heading", { name: "Day 21", exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(activate).toHaveCount(0);
  await save.evaluate((button) => button.click());
  expect((await list()).plans).toHaveLength(0);

  const requestIds = [];
  await page.route("**/api/v1/plans", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requestIds.push(route.request().postDataJSON().clientRequestId);
    if (requestIds.length === 1) {
      expect((await route.fetch({ maxRetries: 0 })).status()).toBe(201);
      return route.abort("failed");
    }
    return route.continue();
  });
  await approve.check();
  await save.evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(page.getByRole("alert")).toContainText("The save could not be confirmed");
  expect(requestIds).toHaveLength(1);
  expect((await list()).plans.map(({ status, title }) => [status, title])).toEqual([["saved", "First synthetic plan"]]);

  const retriedSave = page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname === "/api/v1/plans");
  await save.click();
  expect((await retriedSave).status()).toBe(200);
  expect(requestIds).toEqual([requestIds[0], requestIds[0]]);
  await expect(page.getByText("Plan saved. You can now activate it.")).toBeVisible();
  await activate.click();
  await expect(page.getByText("Plan activated.", { exact: false })).toBeVisible();
  expect((await list()).plans.map(({ status }) => status)).toEqual(["active"]);

  await back.click();
  await createPlan(page, "Second synthetic plan");
  await expect(approve).not.toBeChecked();
  await approve.check();
  await save.click();
  await expect(page.getByText("Plan saved. You can now activate it.")).toBeVisible();
  await activate.click();
  await expect(page.getByText("Plan activated.", { exact: false })).toBeVisible();

  await back.click();
  await expect(page.getByRole("region", { name: "Second synthetic plan" })).toBeVisible();
  await page.getByRole("button", { name: "Open First synthetic plan" }).click();
  await expect(page.getByRole("heading", { name: "First synthetic plan" })).toBeFocused();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await expect(activate).toHaveCount(0);
  const checkInResponse = await page.request.put("/api/v1/check-ins/today", { headers, data: { followedPlan: true } });
  expect(checkInResponse.ok()).toBeTruthy();
  const { checkIn } = await checkInResponse.json();
  const tomorrow = new Date(`${checkIn.checkDate}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const nextDate = tomorrow.toISOString().slice(0, 10);

  await back.click();
  await createPlan(page, "Third synthetic plan");
  await approve.check();
  await save.click();
  // After today's check-in, the replacement starts on the next Istanbul day.
  const deferredActivation = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/activate"));
  await activate.click();
  const activated = await deferredActivation;
  expect(activated.status()).toBe(200);
  const { plan: replacement } = await activated.json();
  expect(replacement).toMatchObject({ status: "active", startDate: nextDate, activeFrom: nextDate });
  const plans = (await list()).plans;
  expect(plans.map(({ status }) => status)).toEqual(["active", "archived", "archived"]);
  expect(plans.find(({ id }) => id === checkIn.planId)).toMatchObject({ status: "archived", activeUntil: nextDate });

  const calendar = await page.request.get(`/api/v1/calendar?from=${checkIn.checkDate}&to=${nextDate}`, { headers });
  expect(calendar.status()).toBe(200);
  expect((await calendar.json()).days).toMatchObject([
    { date: checkIn.checkDate, planId: checkIn.planId, followedPlan: true },
    { date: nextDate, planId: replacement.id, dayNumber: 1, followedPlan: null },
  ]);
  await expect(page.getByRole("status").filter({ hasText: "Because you already checked in today, it starts tomorrow" })).toBeVisible();

  await openAccountMenu(page);
  await page.getByRole("button", { name: "Türkçe" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Beslenme Programları", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("status").filter({ hasText: "yarından itibaren (İstanbul saati) uygulanacak" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("a plan needs a name and an unsaved draft can be discarded", async ({ page, account }) => {
  const headers = await openNutritionPlans(page, account);
  await expect(page.getByText("You have no saved plans yet.")).toBeVisible();
  const proposals = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/v1/ai/plan-proposals")) proposals.push(request.postDataJSON());
  });
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a name for your plan.");
  expect(proposals).toHaveLength(0);

  await createPlan(page, "Discarded synthetic plan");
  expect(proposals).toEqual([{ locale: "en" }]);
  // Exact match: the preview's "Rename Discarded synthetic plan" button also contains "Discard".
  await page.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Nutrition Plans" })).toBeVisible();
  await expect(page.getByText("You have no saved plans yet.")).toBeVisible();
  expect((await (await page.request.get("/api/v1/plans", { headers })).json()).plans).toEqual([]);
});

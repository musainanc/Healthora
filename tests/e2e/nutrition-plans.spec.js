import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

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

test("reviews and revises a plan before an explicit save and separate activation", async ({ page, account }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const headers = await openNutritionPlans(page, account);

  const preview = page.getByRole("region", { name: /Synthetic (revised )?meal plan/ });
  const generate = page.getByRole("button", { name: "Generate a plan" });
  const approve = page.getByRole("checkbox", { name: /approve saving/ });
  const save = page.getByRole("button", { name: "Save Plan" });
  const activate = page.getByRole("button", { name: "Activate Plan" });
  const list = async () => (await page.request.get("/api/v1/plans", { headers })).json();

  await expect(page.getByText("You have no saved plans yet.")).toBeVisible();
  await generate.click();
  await expect(preview.getByRole("heading", { name: "Synthetic meal plan" })).toBeFocused();
  await expect(preview.getByText("Portion · 1 bowl").first()).toBeVisible();
  await expect(preview.getByText("0 g").first()).toBeVisible();
  await preview.getByText("Week 3", { exact: true }).click();
  await expect(preview.getByRole("heading", { name: "Day 21", exact: true })).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(activate).toHaveCount(0);
  await save.evaluate((button) => button.click());
  expect((await list()).plans).toHaveLength(0);

  await approve.check();
  await preview.getByText("Choose days or meals (optional)").click();
  await preview.getByRole("group", { name: "Day 2", exact: true }).getByRole("checkbox", { name: "Oat bowl" }).check();
  await page.getByRole("textbox", { name: "What should change?" }).fill("Change this breakfast");
  await page.getByRole("button", { name: "Request changes" }).click();
  const mealTitles = preview.locator("strong");
  await expect(mealTitles.filter({ hasText: /^Revised oat bowl$/ })).toHaveCount(1);
  await expect(mealTitles.filter({ hasText: /^Oat bowl$/ })).toHaveCount(20);
  await expect(approve).not.toBeChecked();

  await approve.check();
  await page.getByRole("textbox", { name: "What should change?" }).fill("Use a different breakfast");
  await page.getByRole("button", { name: "Request changes" }).click();
  await expect(preview.getByRole("heading", { name: "Synthetic revised meal plan" })).toBeFocused();
  await expect(approve).not.toBeChecked();
  await expect(save).toBeDisabled();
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
  expect((await list()).plans.map(({ status }) => status)).toEqual(["saved"]);

  const retriedSave = page.waitForResponse((response) =>
    response.request().method() === "POST" && new URL(response.url()).pathname === "/api/v1/plans");
  await save.click();
  expect((await retriedSave).status()).toBe(200);
  expect(requestIds).toEqual([requestIds[0], requestIds[0]]);
  await expect(page.getByText("Plan saved. You can now activate it.")).toBeVisible();
  await activate.click();
  await expect(page.getByText("Plan activated.", { exact: false })).toBeVisible();
  expect((await list()).plans.map(({ status }) => status)).toEqual(["active"]);

  await generate.click();
  await expect(approve).not.toBeChecked();
  await approve.check();
  await save.click();
  await expect(page.getByText("Plan saved. You can now activate it.")).toBeVisible();
  await activate.click();
  await expect(page.getByText("Plan activated.", { exact: false })).toBeVisible();

  const history = page.getByRole("region", { name: "Your plans" });
  await history.getByRole("button", { name: "Synthetic revised meal plan · Archived" }).click();
  await expect(preview.getByRole("heading", { name: "Synthetic revised meal plan" })).toBeFocused();
  await expect(activate).toHaveCount(0);
  const checkInResponse = await page.request.put("/api/v1/check-ins/today", { headers, data: { followedPlan: true } });
  expect(checkInResponse.ok()).toBeTruthy();
  const { checkIn } = await checkInResponse.json();
  const tomorrow = new Date(`${checkIn.checkDate}T00:00:00Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const nextDate = tomorrow.toISOString().slice(0, 10);

  await generate.click();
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

  await page.getByLabel("Language").selectOption("tr");
  await expect(page.getByRole("heading", { name: "Beslenme Programları" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "yarından itibaren (İstanbul saati) uygulanacak" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("targeted revisions retain the preview diet and changing it offers a whole-plan revision", async ({ page, account }) => {
  const headers = await openNutritionPlans(page, account);
  const preference = page.getByLabel("Dietary preference for this preview");
  const review = page.getByRole("region", { name: /Synthetic (revised )?meal plan/ });
  const proposalPath = "/api/v1/ai/plan-proposals";
  const proposalRequests = [];
  const isProposal = (request) => request.method() === "POST" && new URL(request.url()).pathname === proposalPath;
  page.on("request", (request) => {
    if (isProposal(request)) proposalRequests.push(request.postDataJSON());
  });
  const nextProposal = () => page.waitForResponse((response) => isProposal(response.request()));

  await preference.selectOption("vegetarian");
  const generated = nextProposal();
  await page.getByRole("button", { name: "Generate a plan" }).click();
  const currentPreview = await (await generated).json();
  expect(currentPreview.dietaryPreference).toBe("vegetarian");
  await review.getByText("Choose days or meals (optional)").click();
  await review.getByRole("group", { name: "Day 2", exact: true }).getByRole("checkbox", { name: "Apple" }).check();
  await review.getByRole("textbox", { name: "What should change?" }).fill("Change this breakfast");

  const rejected = await page.request.post(proposalPath, {
    headers, data: { currentPreview, dietaryPreference: "vegan", changeRequest: "Change this breakfast",
      mealTargets: [{ dayNumber: 2, position: 1 }] },
  });
  expect(rejected.status()).toBe(422);
  expect((await rejected.json()).error.code).toBe("VALIDATION_FAILED");

  await preference.selectOption("vegan");
  await expect(review.getByRole("status")).toContainText("Changing the dietary preference requires updating the entire plan.");
  await expect(review.getByRole("button", { name: "Request changes", exact: true })).toHaveCount(0);
  expect(proposalRequests).toHaveLength(1);
  await preference.selectOption("");
  const targeted = nextProposal();
  await review.getByRole("button", { name: "Request changes", exact: true }).click();
  const targetedResponse = await targeted;
  expect(targetedResponse.status()).toBe(200);
  expect((await targetedResponse.json()).dietaryPreference).toBe("vegetarian");
  expect(proposalRequests.at(-1)).toMatchObject({
    currentPreview: { dietaryPreference: "vegetarian" }, mealTargets: [{ dayNumber: 2, position: 1 }],
  });
  expect(proposalRequests.at(-1)).not.toHaveProperty("dietaryPreference");
  await expect(review.locator("strong").filter({ hasText: /^Banana$/ })).toHaveCount(1);
  await expect(review.locator("strong").filter({ hasText: /^Apple$/ })).toHaveCount(20);

  await review.getByText("Choose days or meals (optional)").click();
  await review.getByRole("group", { name: "Day 3", exact: true }).getByRole("checkbox", { name: "Whole day" }).check();
  await review.getByRole("textbox", { name: "What should change?" }).fill("Apply my new dietary preference");
  await preference.selectOption("vegan");
  await page.getByLabel("Language").selectOption("tr");
  await expect(review.getByRole("status")).toContainText("Beslenme tercihini değiştirmek için tüm programı güncellemen gerekir.");
  const wholePlan = nextProposal();
  await review.getByRole("button", { name: "Tüm programı güncelle" }).click();
  const wholePlanResponse = await wholePlan;
  expect(wholePlanResponse.status()).toBe(200);
  expect((await wholePlanResponse.json()).dietaryPreference).toBe("vegan");
  expect(proposalRequests.at(-1)).toMatchObject({
    dietaryPreference: "vegan", locale: "tr", currentPreview: { dietaryPreference: "vegetarian" },
  });
  expect(proposalRequests.at(-1)).not.toHaveProperty("mealTargets");
  expect(proposalRequests.at(-1)).not.toHaveProperty("dayNumbers");
  await expect(review.getByRole("heading", { name: "Synthetic revised meal plan" })).toBeFocused();
  await expect(review.locator("strong").filter({ hasText: /^Banana$/ })).toHaveCount(21);
});

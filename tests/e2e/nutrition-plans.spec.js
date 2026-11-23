import { expect } from "@playwright/test";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

test("reviews and revises a plan before an explicit save and separate activation", async ({ page, account }) => {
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
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#nutrition-plans");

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
  expect((await page.request.put("/api/v1/check-ins/today", { headers, data: { followedPlan: true } })).ok()).toBeTruthy();

  await generate.click();
  await approve.check();
  await save.click();
  const blocked = page.waitForResponse((response) => new URL(response.url()).pathname.endsWith("/activate"));
  await activate.click();
  expect((await blocked).status()).toBe(409);
  await expect(page.getByRole("alert")).toContainText("You already checked in today");
  expect((await list()).plans.map(({ status }) => status)).toEqual(["saved", "active", "archived"]);

  await page.getByLabel("Language").selectOption("tr");
  await expect(page.getByRole("heading", { name: "Beslenme Programları" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Bugün için uyum kaydı oluşturdun");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

import { expect, test } from "@playwright/test";

test("a new user sees empty dashboard and calendar states", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html");
  await expect(page.getByText("Your health profile is incomplete.")).toBeVisible();
  await expect(page.getByText("No weight measurement yet.")).toBeVisible();
  await expect(page.getByText("No active nutrition plan.")).toBeVisible();
  await expect(page.getByText(/water intake|calories remaining|72 kg|sample data/i)).toHaveCount(0);

  await page.getByRole("link", { name: "Calendar" }).click();
  await expect(page.getByText("No records for this day.")).toBeVisible();
  await expect(page.locator(".dashboard-calendar-record-dot")).toHaveCount(0);

  await page.getByRole("link", { name: "My Goal" }).click();
  await expect(page.getByLabel("Current weight (kg)")).toHaveValue("");
  await expect(page.getByRole("textbox", { name: "Height (cm)" })).toHaveValue("");
});

test("loading and error messages are accessible without presenting empty data as a successful result", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html?status=loading");
  await expect(page.getByRole("status")).toHaveText("Loading your dashboard…");
  await expect(page.getByText("No active nutrition plan.")).toHaveCount(0);

  await page.goto("/tests/browser/dashboard.html?status=error");
  await expect(page.getByRole("alert")).toHaveText("Your dashboard data could not be loaded.");
  await expect(page.getByText("No weight measurement yet.")).toHaveCount(0);
});

import { expect, test } from "@playwright/test";

async function signInCalendarFixture(page) {
  await page.addInitScript(() => {
    sessionStorage.setItem("healthora-test-account", JSON.stringify({ uid: "browser-test-user" }));
    sessionStorage.setItem("healthora-test-session", "true");
  });
}

test("a new user sees empty dashboard and calendar states", async ({ page }) => {
  await signInCalendarFixture(page);
  await page.route("**/api/v1/calendar?*", (route) => route.fulfill({ json: { days: [] } }));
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

test("the goal preview uses the saved calorie target until the form changes", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html?savedGoal");
  const calorieCard = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Daily calorie target" }),
  });
  await expect(calorieCard).toContainText("2,050");

  await page.getByRole("link", { name: "My Goal" }).click();
  const preview = page.getByRole("complementary", { name: "Goal preview" }).getByRole("status");
  await expect(preview).toHaveText("2,050");
  await page.getByLabel("Target weight (kg)").fill("74");
  await expect(preview).toHaveText("—");
});

test("the monthly calendar shows backend cycle days and preserves missing nutrition values", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-02-01T12:00:00Z"));
  await signInCalendarFixture(page);
  await page.route("**/api/v1/calendar?*", async (route) => {
    const { searchParams } = new URL(route.request().url());
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const days = [];
    for (let time = Date.parse(from); time <= Date.parse(to); time += 86_400_000) {
      const date = new Date(time).toISOString().slice(0, 10);
      const offset = (time - Date.parse("2026-02-01")) / 86_400_000;
      const dayNumber = offset < 0 ? null : offset % 21 + 1;
      days.push({
        date, dayNumber, planId: dayNumber === null ? null : "1",
        calorieTargetKcal: dayNumber === 1 ? 1800 : null, proteinTargetG: null,
        meals: dayNumber === null ? [] : [{ mealType: "breakfast", title: "Oat bowl", proteinG: 0 }],
      });
    }
    await route.fulfill({ json: { days } });
  });

  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/tests/browser/dashboard.html#calendar");
  const summary = page.getByRole("region", { name: "Daily summary" });
  await expect(summary).toContainText("Program day 1");
  await expect(summary).toContainText("Oat bowl");
  await expect(summary).toContainText("1,800 kcal");
  await expect(summary).toContainText("0 g");
  await expect(summary.getByText("0 kcal", { exact: true })).toHaveCount(0);
  await expect(summary.getByText("Planned protein", { exact: true })).toHaveCount(1);

  const day22 = page.getByRole("button", { name: /February 22, 2026/ });
  await day22.focus();
  await page.keyboard.press("Enter");
  await expect(day22).toHaveAttribute("aria-pressed", "true");
  await expect(summary).toContainText("February 22, 2026");
  await expect(summary).toContainText("Program day 1");

  const previousMonth = page.waitForRequest((request) => request.url().includes("from=2026-01-01&to=2026-01-31"));
  await page.getByRole("button", { name: "Previous month" }).click();
  expect((await previousMonth).headers().authorization).toBe("Bearer browser-test-token");
  await expect(page.getByRole("heading", { name: "January 2026" })).toBeVisible();
  await expect(summary).toContainText("No meal plan for this day.");
  await expect(summary).not.toContainText("Oat bowl");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole("button", { name: "Next month" }).click();
  await expect(page.getByRole("heading", { name: "February 2026" })).toBeVisible();
  await expect(summary).toContainText("Program day 1");
});

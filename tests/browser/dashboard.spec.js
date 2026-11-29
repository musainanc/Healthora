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
  const overview = page.locator('[data-dashboard-view="dashboard-main"]');
  await expect(overview.getByText("Your health profile is incomplete.")).toBeVisible();
  await expect(overview.getByText("No weight measurement yet.")).toBeVisible();
  await expect(overview.getByText("No active nutrition plan.")).toBeVisible();
  await expect(page.getByText(/water intake|calories remaining|72 kg|sample data|Planned calories/i)).toHaveCount(0);

  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.getByText("No records for this day.")).toBeVisible();
  await expect(page.locator(".dashboard-calendar-record-dot")).toHaveCount(0);
  await expect(page.getByText(/underlined/i)).toHaveCount(0);

  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Measurement (kg)" })).toHaveValue("");
  await expect(page.getByRole("region", { name: "Current weight" }).locator(".weight-current-value")).toHaveText("—");
});

test("menu links open each view at the top and the account menu holds language and sign-out", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/tests/browser/dashboard.html?savedGoal#weight-goal");
  await page.evaluate(() => window.scrollTo(0, 600));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.getByRole("link", { name: "Calendar", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  const header = page.locator(".dashboard-header");
  await expect(header.getByRole("combobox")).toHaveCount(0);
  await expect(header.getByRole("button", { name: "Log Out" })).toHaveCount(0);

  const menu = page.getByRole("button", { name: "Open the account menu for Test User" });
  await menu.click();
  await expect(page.getByRole("button", { name: "Log Out" })).toBeVisible();
  await page.getByRole("button", { name: "Türkçe" }).click();
  await expect(page.getByRole("link", { name: "Takvim" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Çıkış Yap" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Test User için hesap menüsünü aç" })).toBeFocused();
  await page.evaluate(() => localStorage.removeItem("healthora.language"));
});

test("loading and error messages are accessible without presenting empty data as a successful result", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html?status=loading");
  await expect(page.getByRole("status")).toHaveText("Loading your dashboard…");
  await expect(page.getByText("No active nutrition plan.")).toHaveCount(0);

  await page.goto("/tests/browser/dashboard.html?status=error");
  await expect(page.getByRole("alert")).toHaveText("Your dashboard data could not be loaded.");
  await expect(page.getByText("No weight measurement yet.")).toHaveCount(0);
});

test("the saved calorie target appears on the overview and with its maintenance difference in My Goal", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html?savedGoal");
  await expect(page.getByRole("article", { name: "Daily calorie target" })).toContainText("2,050 kcal");

  await page.getByRole("link", { name: "My Goal", exact: true }).click();
  const energy = page.getByRole("region", { name: "Daily energy" });
  await expect(energy).toContainText("2,050");
  await expect(energy).toContainText("2,300 kcal");
  await expect(energy).toContainText("−250 kcal");
  await expect(page.getByRole("button", { name: /Goal: Lose weight/ })).toBeVisible();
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
  await expect(summary.getByText("Calories", { exact: true })).toHaveCount(1);
  await expect(summary.getByText(/Planned/)).toHaveCount(0);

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

test("on a phone every menu item fits in a bottom tab bar without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/tests/browser/dashboard.html?savedGoal");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const links = nav.getByRole("link");
  await expect(links).toHaveCount(5);
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = await link.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(360);
  }
  const bar = await nav.boundingBox();
  expect(Math.round(bar.y + bar.height)).toBe(740);
  // A fixed height: safe-area padding made the bar grow while Android Chrome scrolled.
  expect(bar.height).toBeLessThanOrEqual(72);
  expect(await nav.evaluate((element) => getComputedStyle(element).paddingBottom)).toBe("6px");
  expect(await nav.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  // The bar stays in place while the page scrolls, and the last content is not hidden behind it.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const scrolled = await nav.boundingBox();
  expect(Math.round(scrolled.y + scrolled.height)).toBe(740);
  expect(scrolled.height).toBe(bar.height);
  const footer = await page.locator(".dashboard-footer").boundingBox();
  expect(footer.y + footer.height).toBeLessThanOrEqual(bar.y);

  await nav.getByRole("link", { name: "AI Assistant", exact: true }).click();
  await expect(nav.getByRole("link", { name: "AI Assistant", exact: true })).toHaveAttribute("aria-current", "page");
});

test("the loading mark keeps its leaf centered inside the ring", async ({ page }) => {
  await page.goto("/tests/browser/dashboard.html?status=loading");
  const ring = await page.locator(".loading-mark").boundingBox();
  const leaf = await page.locator(".loading-leaf .hl-icon").boundingBox();
  const center = (box) => [box.x + box.width / 2, box.y + box.height / 2];
  const [ringX, ringY] = center(ring);
  const [leafX, leafY] = center(leaf);
  expect(Math.abs(ringX - leafX)).toBeLessThan(1.5);
  expect(Math.abs(ringY - leafY)).toBeLessThan(1.5);
  expect(leaf.width).toBeLessThan(ring.width / 2);
});

for (const width of [1280, 360]) {
  test(`at ${width} px the plan menu is fully visible and renames a plan`, async ({ page }) => {
    await signInCalendarFixture(page);
    await page.setViewportSize({ width, height: 700 });
    let title = "Winter plan";
    const renames = [];
    await page.route("**/api/v1/plans", (route) => route.fulfill({
      json: { plans: [{ id: "5", title, status: "saved", createdAt: "2026-11-20T10:00:00Z" }], nextBeforeId: null },
    }));
    await page.route("**/api/v1/plans/5", async (route) => {
      renames.push(route.request().postDataJSON());
      title = renames.at(-1).title;
      await route.fulfill({ json: { plan: { id: "5", title, status: "saved" } } });
    });
    await page.goto("/tests/browser/dashboard.html?savedGoal#nutrition-plans");
    await page.getByRole("button", { name: "More actions for Winter plan" }).click();
    for (const name of ["Activate Plan", "Rename Winter plan", "Delete Winter plan"]) {
      await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
    }
    await page.getByRole("button", { name: "Rename Winter plan" }).click();
    const dialog = page.getByRole("dialog", { name: "Rename plan" });
    await dialog.getByRole("textbox", { name: "Plan name" }).fill("Spring plan");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Plan name updated.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open Spring plan" })).toBeVisible();
    expect(renames).toEqual([{ title: "Spring plan" }]);
  });
}

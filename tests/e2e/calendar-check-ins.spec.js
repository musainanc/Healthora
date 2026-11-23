import { expect } from "@playwright/test";
import { adminPool } from "./support/database.js";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";

test("calendar shows only confirmed answers, supports changes and restores history", async ({ page, account }) => {
  const uid = fixtureUid(account.email);
  const headers = { Authorization: "Bearer " + fixtureToken(uid) };
  const bootstrap = await page.request.post("/api/v1/auth/bootstrap", { headers, data: {} });
  expect(bootstrap.status()).toBe(200);
  const { userId } = await bootstrap.json();
  expect((await page.request.put("/api/v1/profile", {
    headers,
    data: { birthDate: "2000-02-29", heightCm: 172, activityLevel: "moderately_active" },
  })).status()).toBe(200);
  const saved = await page.request.post("/api/v1/plans", {
    headers,
    data: {
      clientRequestId: "calendar-check-in",
      plan: {
        title: "Synthetic calendar plan",
        days: Array.from({ length: 21 }, (_, index) => ({
          dayNumber: index + 1,
          meals: [{ mealType: "breakfast", title: "Oat bowl" }],
        })),
      },
    },
  });
  expect(saved.status()).toBe(201);
  const { plan } = await saved.json();
  const admin = adminPool();
  try {
    const { rows: [dates] } = await admin.query(`
      SELECT to_char(today, 'YYYY-MM-DD') AS today, to_char(today - 1, 'YYYY-MM-DD') AS yesterday
      FROM (SELECT (statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date AS today) dates
    `);
    await admin.query(`
      UPDATE public.nutrition_plans SET status = 'active', start_date = $1, active_from = $1
      WHERE id = $2 AND user_id = $3
    `, [dates.yesterday, plan.id, userId]);
    await admin.query(`
      INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
      VALUES ($1, $2, $3, 1, false)
    `, [userId, plan.id, dates.yesterday]);

    await page.goto("/");
    await page.evaluate(({ uid, email, displayName }) => {
      sessionStorage.setItem("healthora.e2e.account", JSON.stringify({ uid, email, displayName }));
      sessionStorage.setItem("healthora.e2e.active", "true");
    }, { uid, email: account.email, displayName: account.displayName });
    await page.reload();
    await page.getByRole("link", { name: "Calendar" }).click();
    const summary = page.getByRole("region", { name: "Daily summary" });
    const todayCell = page.locator('[aria-current="date"]');
    const controls = page.getByRole("group", { name: "Daily check-in" });
    const yes = controls.getByRole("button", { name: "Yes", exact: true });
    const no = controls.getByRole("button", { name: "No", exact: true });
    await expect(summary.getByText("Unanswered", { exact: true })).toBeVisible();
    await expect(todayCell).toHaveAccessibleName(/Unanswered$/);

    const gate = Promise.withResolvers();
    await page.route("**/api/v1/check-ins/today", async (route) => {
      await gate.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await yes.click();
      await expect(summary.getByText("Saving check-in…")).toBeVisible();
      await expect(yes).toBeDisabled();
      await expect(no).toBeDisabled();
      await expect(todayCell).toHaveAccessibleName(/Unanswered$/);
      const query = "/api/v1/check-ins?from=" + dates.today + "&to=" + dates.today;
      const beforeSave = await page.request.get(query, { headers });
      expect(await beforeSave.json()).toMatchObject({ checkIns: [{ followedPlan: null }] });
      await page.route("**/api/v1/calendar?*", (route) => route.abort("failed"), { times: 1 });
    } finally {
      gate.resolve();
    }
    await expect(yes).toHaveAttribute("aria-pressed", "true");
    await expect(todayCell).toHaveAccessibleName(/Yes$/);
    await expect(summary.getByText("The meal plan could not be refreshed.")).toBeVisible();
    await expect(yes).toHaveAttribute("aria-pressed", "true");
    await summary.getByRole("button", { name: "Try again" }).click();
    await expect(yes).toHaveAttribute("aria-pressed", "true");

    await page.route("**/api/v1/check-ins/today", (route) => route.abort("failed"), { times: 1 });
    await no.click();
    await expect(summary.getByRole("alert")).toHaveText("The check-in could not be saved.");
    await expect(yes).toHaveAttribute("aria-pressed", "true");
    await expect(todayCell).toHaveAccessibleName(/Yes$/);

    await no.click();
    await expect(no).toHaveAttribute("aria-pressed", "true");
    await expect(summary.getByRole("alert")).toHaveCount(0);
    await expect(todayCell).toHaveAccessibleName(/No$/);
    await page.reload();
    await expect(no).toHaveAttribute("aria-pressed", "true");
    await expect(todayCell).toHaveAccessibleName(/No$/);

    if (dates.yesterday.slice(0, 7) !== dates.today.slice(0, 7)) {
      await page.getByRole("button", { name: "Previous month" }).click();
    }
    const previousDate = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" })
      .format(new Date(dates.yesterday + "T00:00:00Z"));
    const previousDay = page.getByRole("button", { name: `${previousDate}, Program day 1, No`, exact: true });
    await previousDay.click();
    await expect(summary.getByText("No", { exact: true })).toBeVisible();
    await expect(controls).toHaveCount(0);
  } finally {
    try {
      await admin.query("DELETE FROM public.plan_check_ins WHERE user_id = $1", [userId]);
    } finally {
      await admin.end();
    }
  }
});

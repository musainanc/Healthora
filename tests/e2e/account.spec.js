import { expect } from "@playwright/test";
import { adminPool } from "./support/database.js";
import { test } from "./support/fixtures.js";
import { fixtureToken, fixtureUid } from "./support/identity.js";
import { completeOnboarding, logOut, openProfileDialog } from "./support/onboarding.js";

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

  const weight = apiResponse(page, "POST", "/weights");
  const saved = apiResponse(page, "PUT", "/profile");
  await completeOnboarding(page);
  expect((await weight).status()).toBe(201);
  expect((await saved).status()).toBe(200);
  await expect(dashboard).toBeVisible();

  const reloaded = apiResponse(page, "GET", "/profile");
  await page.reload();
  const reloadedResponse = await reloaded;
  expect(reloadedResponse.status()).toBe(200);
  expect(await reloadedResponse.json()).toMatchObject({
    onboardingComplete: true,
    profile: {
      userId, birthDate: "2000-02-29", heightCm: 172.55, activityLevel: "moderately_active",
      sexForCalculation: "female", goalType: "maintenance", targetWeightKg: null, goalStartWeightKg: 64,
    },
    currentWeightKg: 64,
  });
  await expect(dashboard).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
  await expect(onboarding).toHaveCount(0);
  const dialog = await openProfileDialog(page);
  await expect(dialog.getByLabel("Height (cm)")).toHaveValue("172.55");
  await expect(dialog.getByLabel("Current weight (kg)")).toHaveValue("64");
  await expect(dialog.getByRole("radio", { name: /Maintain weight/ })).toBeChecked();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await logOut(page);
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  await fillCredentials(page, account);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await expect(page.getByRole("link", { name: "My Goal", exact: true })).toBeVisible();
  await expect(onboarding).toHaveCount(0);
});

test("an authenticated account sends a chat message and reads the deterministic reply history", async ({ request, account }) => {
  const conversationsPath = "/api/v1/ai/conversations";
  const data = { title: "Synthetic wellness conversation" };
  expect((await request.post(conversationsPath, { data })).status()).toBe(401);

  const headers = { Authorization: "Bearer " + fixtureToken(fixtureUid(account.email)) };
  expect((await request.post("/api/v1/auth/bootstrap", { headers, data: {} })).status()).toBe(200);

  const created = await request.post(conversationsPath, { headers, data });
  expect(created.status()).toBe(201);
  const { conversation } = await created.json();
  expect(conversation.title).toBe(data.title);

  const messagesPath = conversationsPath + "/" + conversation.id + "/messages";
  const turn = { content: "Synthetic wellness question", requestId: "t06-chat-turn" };
  const sent = await request.post(messagesPath, { headers, data: turn });
  expect(sent.status()).toBe(201);
  const { userMessage, assistantMessage } = await sent.json();
  expect(userMessage).toMatchObject({
    conversationId: conversation.id, role: "user", status: "completed",
    content: turn.content, requestId: turn.requestId, sequenceNumber: 1,
  });
  expect(assistantMessage).toMatchObject({
    conversationId: conversation.id, role: "assistant", status: "completed",
    content: "Synthetic wellness response.", requestId: turn.requestId, sequenceNumber: 2,
  });

  const history = await request.get(messagesPath, { headers });
  expect(history.status()).toBe(200);
  expect(await history.json()).toEqual({ messages: [userMessage, assistantMessage], nextAfterSequence: null });
});

async function registerCalendarAccount(page, account) {
  await page.goto("/");
  await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByLabel("Display Name").fill(account.displayName);
  await fillCredentials(page, account);
  await page.getByLabel("Confirm Password").fill(account.password);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  await completeOnboarding(page);
  await expect(page.getByRole("link", { name: "Calendar", exact: true })).toBeVisible();

}

test("calendar reads the saved plan on its 22nd day and shows dates before activation as empty", async ({ page, account }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await registerCalendarAccount(page, account);

  const headers = { Authorization: "Bearer " + fixtureToken(fixtureUid(account.email)) };
  const saved = await page.request.post("/api/v1/plans", {
    headers,
    data: {
      clientRequestId: "g17-calendar-plan",
      plan: {
        title: "Synthetic calendar plan",
        days: Array.from({ length: 21 }, (_, index) => ({
          dayNumber: index + 1,
          ...(index === 0 && { calorieTargetKcal: 1800 }),
          meals: [{ mealType: "breakfast", title: "Synthetic breakfast " + (index + 1) }],
        })),
      },
    },
  });
  expect(saved.status()).toBe(201);
  const { plan } = await saved.json();
  const activated = await page.request.post("/api/v1/plans/" + plan.id + "/activate", { headers });
  expect(activated.status()).toBe(200);
  const { plan: { startDate } } = await activated.json();
  const start = Date.parse(startDate + "T12:00:00Z");
  const cycleDay22 = new Date(start + 21 * 86_400_000);
  const beforeActivation = new Date(start - 86_400_000);

  await page.clock.setFixedTime(cycleDay22);
  const calendar = apiResponse(page, "GET", "/calendar");
  await page.goto("/?view=calendar#calendar");
  expect((await calendar).status()).toBe(200);
  const summary = page.getByRole("region", { name: "Daily summary" });
  await expect(summary).toContainText("Program day 1");
  await expect(summary).toContainText("Synthetic breakfast 1");
  await expect(summary).toContainText("1,800 kcal");
  await expect(summary).not.toContainText("Planned protein");

  if (beforeActivation.getUTCMonth() !== cycleDay22.getUTCMonth()) {
    await page.getByRole("button", { name: "Previous month" }).click();
  }
  const formattedDate = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" }).format(beforeActivation);
  await page.getByRole("button", { name: formattedDate, exact: true }).click();
  await expect(summary).toContainText("No meal plan for this day.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("calendar shows the archived and active plans on their effective dates in the same month", async ({ page, account }) => {
  await registerCalendarAccount(page, account);
  const headers = { Authorization: "Bearer " + fixtureToken(fixtureUid(account.email)) };
  const planIds = [];
  for (const meal of ["Archived plan breakfast", "Active plan breakfast"]) {
    const response = await page.request.post("/api/v1/plans", {
      headers,
      data: {
        clientRequestId: meal,
        plan: {
          title: meal,
          days: Array.from({ length: 21 }, (_, index) => ({
            dayNumber: index + 1,
            meals: [{ mealType: "breakfast", title: meal }],
          })),
        },
      },
    });
    expect(response.status()).toBe(201);
    const { plan } = await response.json();
    planIds.push(plan.id);
  }

  // Seed effective dates in the disposable database so the boundary is independent of today's date.
  const pool = adminPool();
  try {
    const { rowCount } = await pool.query(`
      UPDATE public.nutrition_plans AS plan
      SET status = fixture.status, start_date = fixture.effective_date,
          active_from = fixture.effective_date, active_until = fixture.until_date
      FROM public.app_users AS account, (
        VALUES ($1::bigint, 'archived', DATE '2026-02-10', DATE '2026-02-15'),
               ($2::bigint, 'active', DATE '2026-02-15', NULL)
      ) AS fixture(id, status, effective_date, until_date)
      WHERE plan.id = fixture.id AND plan.user_id = account.id
        AND account.firebase_uid = $3 AND plan.status = 'saved'
    `, [...planIds, fixtureUid(account.email)]);
    expect(rowCount).toBe(2);
  } finally {
    await pool.end();
  }

  await page.clock.setFixedTime(new Date("2026-02-14T12:00:00Z"));
  await page.goto("/?view=calendar-history#calendar");
  const summary = page.getByRole("region", { name: "Daily summary" });
  await expect(summary).toContainText("February 14, 2026");
  await expect(summary).toContainText("Archived plan breakfast");
  await expect(summary).not.toContainText("Active plan breakfast");

  await page.getByRole("button", { name: /February 15, 2026/ }).click();
  await expect(summary).toContainText("February 15, 2026");
  await expect(summary).toContainText("Active plan breakfast");
  await expect(summary).not.toContainText("Archived plan breakfast");
  await expect(page.getByRole("heading", { name: "February 2026" })).toBeVisible();
});

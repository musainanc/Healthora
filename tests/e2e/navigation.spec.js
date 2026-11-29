import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { adminPool } from "./support/database.js";
import { test } from "./support/fixtures.js";
import { fixtureUid } from "./support/identity.js";
import { completeOnboarding, logOut, openProfileDialog } from "./support/onboarding.js";

const views = [
  { link: "Overview", hash: "#dashboard-main", heading: (account) => "Hello, " + account.displayName },
  { link: "Calendar", hash: "#calendar", heading: () => "Calendar" },
  { link: "Nutrition Plans", hash: "#nutrition-plans", heading: () => "Nutrition Plans" },
  { link: "My Goal", hash: "#weight-goal", heading: () => "My Goal" },
  { link: "AI Assistant", hash: "#assistant", heading: () => "AI Assistant" },
];

function navigation(page) {
  return page.getByRole("navigation", { name: "Main navigation" });
}

async function expectView(page, account, view) {
  await expect(page).toHaveURL(new RegExp(view.hash + "$"));
  await expect(navigation(page).getByRole("link", { name: view.link, exact: true })).toHaveAttribute("aria-current", "page");
  await expect(navigation(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole("heading", { name: view.heading(account), exact: true })).toBeVisible();
  for (const other of views.filter(({ hash }) => hash !== view.hash)) {
    await expect(page.getByRole("heading", { name: other.heading(account), exact: true })).toHaveCount(0);
  }
}

async function fillCredentials(page, account) {
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
}

async function signUp(page, account, { fromLogin = false } = {}) {
  if (fromLogin) await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  else await page.getByRole("button", { name: "Create Account" }).click();
  await page.getByLabel("Display Name").fill(account.displayName);
  await fillCredentials(page, account);
  await page.getByLabel("Confirm Password").fill(account.password);
  await page.getByRole("button", { name: "Sign Up", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Complete your health profile" })).toBeVisible();
  await expect(navigation(page)).toHaveCount(0);
  await completeOnboarding(page, { birthDate: "1995-06-15", heightCm: "170", weightKg: "70", activity: /Lightly active/ });
  await expect(navigation(page)).toBeVisible();
}

async function expectOverviewAfterSignIn(page, account) {
  await expect(navigation(page).getByRole("link", { name: "Overview", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(navigation(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(page.getByRole("heading", { name: views[0].heading(account), exact: true })).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
}

async function signIn(page, account) {
  await fillCredentials(page, account);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
}

async function signOutFromGoalAfterCalendar(page, account, { back = true } = {}) {
  await navigation(page).getByRole("link", { name: "Calendar", exact: true }).click();
  await expectView(page, account, views[1]);
  await navigation(page).getByRole("link", { name: "My Goal", exact: true }).click();
  await expectView(page, account, views[3]);
  await logOut(page);
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  expect(new URL(page.url()).hash).toBe("");
  await expectSignedOut(page);
  if (!back) return;

  // Back returns to the earlier session's Calendar entry while the login screen stays visible.
  await page.goBack();
  await expect(page).toHaveURL(/#calendar$/);
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  await expectSignedOut(page);
}

async function expectSignedOut(page) {
  await expect(navigation(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log Out", exact: true })).toHaveCount(0);
  expect((await page.request.get("/api/v1/dashboard")).status()).toBe(401);
}

test("a signed-out deep link opens after sign-up and every main screen is reachable from one navigation", async ({ page, account }) => {
  await page.goto("/#calendar");
  await expect(page.getByRole("heading", { name: "Start your healthier life with small steps" })).toBeVisible();
  await expectSignedOut(page);

  await signUp(page, account);
  await expectView(page, account, views[1]);

  for (const view of [...views.slice(2), views[0]]) {
    await navigation(page).getByRole("link", { name: view.link, exact: true }).click();
    await expectView(page, account, view);
  }

  const overview = page.locator('[data-dashboard-view="dashboard-main"]');
  await expect(overview.getByRole("region", { name: "Health metrics" })).toBeVisible();
  await expect(overview.getByRole("heading", { name: "Today’s meals" })).toBeVisible();
  await expect(page.getByText(/coming soon/i)).toHaveCount(0);

  await navigation(page).getByRole("link", { name: "Nutrition Plans", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Plan name" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create plan" })).toBeVisible();
  await expect(page.getByLabel("Dietary preference for this preview")).toHaveCount(0);

  await navigation(page).getByRole("link", { name: "My Goal", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Did you follow your plan today?" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Plan adherence" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Weight history" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Measurement (kg)" })).toBeEditable();
  await expect(page.getByLabel("Goal strategy")).toHaveCount(0);
  await expect(page.getByLabel("Excluded foods")).toHaveCount(0);
  await expect(page.getByText(/this session/i)).toHaveCount(0);
  const dialog = await openProfileDialog(page);
  await expect(dialog.getByLabel("Height (cm)")).toHaveValue("170");
  await page.keyboard.press("Escape");

  await navigation(page).getByRole("link", { name: "AI Assistant", exact: true }).click();
  const assistant = page.getByRole("region", { name: "AI Assistant" });
  await assistant.getByRole("button", { name: "New conversation" }).click();
  await expect(assistant.getByRole("textbox", { name: "Message" })).toBeVisible();
  await expect(assistant.getByLabel("Attach a lab report PDF")).toBeAttached();

  await page.goBack();
  await expectView(page, account, views[3]);
  await page.goBack();
  await expectView(page, account, views[2]);
  await page.goForward();
  await expectView(page, account, views[3]);

  await page.reload();
  await expectView(page, account, views[3]);
  await expect(page.getByRole("heading", { name: "Complete your health profile" })).toHaveCount(0);
});

test("keyboard navigation focuses the main region when opening Calendar on a narrow viewport", async ({ page, account }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await signUp(page, account);
  await logOut(page);
  await signIn(page, account);
  await expectOverviewAfterSignIn(page, account);

  for (const view of views.slice(0, 2)) {
    await navigation(page).getByRole("link", { name: view.link, exact: true }).focus();
    await page.keyboard.press("Enter");
    await expectView(page, account, view);
    await expect(page.locator("main#dashboard-main")).toBeFocused();
  }
});

test("after logout and Back, the same account signs in to the overview and a fresh deep link still opens", async ({ page, account }) => {
  await page.goto("/");
  await signUp(page, account);
  await signOutFromGoalAfterCalendar(page, account);

  await signIn(page, account);
  await expectOverviewAfterSignIn(page, account);
  await page.reload();
  await expectOverviewAfterSignIn(page, account);

  await logOut(page);
  await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  // Leave the document first so the bookmarked fragment is a fresh page load, not a same-document hash change.
  await page.goto("about:blank");
  await page.goto("/#assistant");
  await expect(page.getByRole("heading", { name: "Start your healthier life with small steps" })).toBeVisible();
  await expectSignedOut(page);
  await page.getByRole("button", { name: "Log In", exact: true }).click();
  await signIn(page, account);
  await expectView(page, account, views[4]);
  await page.reload();
  await expectView(page, account, views[4]);
});

test("after logout and Back, a new account in the same tab finishes onboarding on the overview", async ({ page, account }) => {
  const nextAccount = {
    ...account,
    email: "t06-" + randomUUID().replaceAll("-", "") + "@example.test",
  };
  try {
    await page.goto("/");
    await signUp(page, account);
    await signOutFromGoalAfterCalendar(page, account);

    await signUp(page, nextAccount, { fromLogin: true });
    await expectOverviewAfterSignIn(page, nextAccount);
  } finally {
    const pool = adminPool();
    try {
      await pool.query("DELETE FROM public.app_users WHERE firebase_uid = $1", [fixtureUid(nextAccount.email)]);
    } finally {
      await pool.end();
    }
  }
});

test("Back after a new account signs in in the same tab keeps that account on the overview", async ({ page, account }) => {
  const nextAccount = {
    ...account,
    email: "t06-" + randomUUID().replaceAll("-", "") + "@example.test",
  };
  try {
    await page.goto("/");
    await signUp(page, account);
    await signOutFromGoalAfterCalendar(page, account, { back: false });

    await signUp(page, nextAccount, { fromLogin: true });
    await expectOverviewAfterSignIn(page, nextAccount);

    // Back reaches the earlier session's Calendar entry while the new account is signed in.
    await page.goBack();
    await expectOverviewAfterSignIn(page, nextAccount);
    await page.reload();
    await expectOverviewAfterSignIn(page, nextAccount);

    await navigation(page).getByRole("link", { name: "Calendar", exact: true }).click();
    await expectView(page, nextAccount, views[1]);
    await page.goBack();
    await expectOverviewAfterSignIn(page, nextAccount);
    await page.goForward();
    await expectView(page, nextAccount, views[1]);
    await page.reload();
    await expectView(page, nextAccount, views[1]);
  } finally {
    const pool = adminPool();
    try {
      await pool.query("DELETE FROM public.app_users WHERE firebase_uid = $1", [fixtureUid(nextAccount.email)]);
    } finally {
      await pool.end();
    }
  }
});

test("a history jump between Calendar entries of two accounts keeps the new account off the earlier entry", async ({ page, account }) => {
  const nextAccount = {
    ...account,
    email: "t06-" + randomUUID().replaceAll("-", "") + "@example.test",
  };
  try {
    await page.goto("/");
    await signUp(page, account);
    await signOutFromGoalAfterCalendar(page, account, { back: false });

    await signUp(page, nextAccount, { fromLogin: true });
    await expectOverviewAfterSignIn(page, nextAccount);
    await navigation(page).getByRole("link", { name: "Calendar", exact: true }).click();
    await expectView(page, nextAccount, views[1]);

    // Two entries back is the earlier account's #calendar entry, so the fragment does not change.
    const events = await page.evaluate(() => new Promise((resolve) => {
      const seen = [];
      const record = (event) => seen.push(event.type);
      window.addEventListener("popstate", record);
      window.addEventListener("hashchange", record);
      history.go(-2);
      setTimeout(() => {
        window.removeEventListener("popstate", record);
        window.removeEventListener("hashchange", record);
        resolve(seen);
      }, 500);
    }));
    expect(events).toEqual(["popstate"]);
    await expectOverviewAfterSignIn(page, nextAccount);

    // Ordinary Back and Forward within the new account's own entries still follow its views.
    await page.goForward();
    await page.goForward();
    await expectView(page, nextAccount, views[1]);
    await page.goBack();
    await expectOverviewAfterSignIn(page, nextAccount);
    await page.goForward();
    await expectView(page, nextAccount, views[1]);
    await page.reload();
    await expectView(page, nextAccount, views[1]);
  } finally {
    const pool = adminPool();
    try {
      await pool.query("DELETE FROM public.app_users WHERE firebase_uid = $1", [fixtureUid(nextAccount.email)]);
    } finally {
      await pool.end();
    }
  }
});

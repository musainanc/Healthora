// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyDashboard } from "../../tests/fixtures/dashboard-response";
import { auth } from "../services/firebase";
import i18n from "../services/i18n";
import { getCalendarToday } from "./calendarDates";
import AccountDashboard from "./AccountDashboard";

vi.mock("../services/firebase", () => ({ auth: { currentUser: null, authStateReady: async () => {} } }));

const userId = "9007199254740993";
const profile = { userId, birthDate: "2000-02-01", heightCm: 180, activityLevel: "sedentary" };
const user = { uid: "synthetic", displayName: "Synthetic Member", getIdToken: vi.fn(async () => "synthetic-token") };

let snapshot;
let fetchApi;
let response;
let measurements;

beforeEach(async () => {
  window.history.replaceState(null, "", "/");
  await i18n.changeLanguage("en");
  auth.currentUser = user;
  const date = getCalendarToday().toISOString().slice(0, 10);
  snapshot = emptyDashboard(profile, date);
  response = () => Response.json(snapshot);
  measurements = [];
  fetchApi = vi.fn(async (url, { headers }) => {
    expect(headers.Authorization).toBe("Bearer synthetic-token");
    if (url.pathname === "/api/v1/dashboard") return response();
    if (url.pathname === "/api/v1/weights") {
      return Response.json({ measurements, currentWeightKg: measurements.at(-1)?.weightKg ?? null });
    }
    throw new Error("Unexpected API call");
  });
  vi.stubGlobal("fetch", fetchApi);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function account(activeUser = user) {
  return <AccountDashboard user={activeUser} userId={userId} onLogout={() => {}} />;
}

function dashboardReads() {
  return fetchApi.mock.calls.filter(([url]) => url.pathname === "/api/v1/dashboard");
}

test("renders one dashboard snapshot across a rerender and language change", async () => {
  const pending = Promise.withResolvers();
  response = () => pending.promise;
  const latestWeight = { id: "45", userId, weightKg: 83.5 };
  Object.assign(snapshot, {
    latestWeight,
    metrics: { ...snapshot.metrics, currentWeightKg: 83.5, bmi: 25.77, targetKcalPerDay: 1900 },
    goal: { goalType: "weight_loss", targetWeightKg: 76 },
    activePlan: { id: "10", title: "Synthetic plan", status: "active" },
    today: {
      ...snapshot.today, planId: "10", dayNumber: 2, calorieTargetKcal: 1850, proteinTargetG: 105,
      meals: [{ mealType: "breakfast", title: "Synthetic oat bowl", carbsG: 38, fatG: 0, proteinG: null }],
    },
    adherence: { ...snapshot.adherence, todayStatus: "yes", streakCount: 3 },
  });
  const { rerender } = render(account());
  expect(screen.getByRole("status").textContent).toBe("Loading your dashboard…");
  await act(async () => pending.resolve(Response.json(snapshot)));
  expect(await screen.findByText("Synthetic oat bowl")).toBeTruthy();
  expect(screen.getByRole("article", { name: "Current weight" }).textContent).toContain("83.5 kg");
  expect(screen.getByText("76 kg")).toBeTruthy();
  const meals = within(screen.getByRole("region", { name: "Today’s meals" }));
  expect(meals.getByText("1,850 kcal")).toBeTruthy();
  expect(meals.getByText("105 g")).toBeTruthy();
  // The day's carbs and fat are the meal totals, so each value appears as a total and on the meal.
  expect(meals.getAllByText("38 g")).toHaveLength(2);
  expect(meals.getAllByText("0 g")).toHaveLength(2);
  expect(screen.getByText("Current streak: 3 days")).toBeTruthy();
  expect(within(screen.getByRole("link", { name: /Today's check-in/ })).getByText("Yes")).toBeTruthy();

  rerender(account());
  await act(async () => i18n.changeLanguage("tr"));
  expect(screen.getByRole("article", { name: "Mevcut kilo" }).textContent).toContain("83,5 kg");
  expect(screen.getByText("Synthetic oat bowl")).toBeTruthy();
  expect(dashboardReads()).toHaveLength(1);
  expect(fetchApi.mock.calls.map(([url]) => url.pathname).sort()).toEqual(["/api/v1/dashboard", "/api/v1/weights"]);
});

test("renders empty and incomplete data without inventing a goal, meals or measurements", async () => {
  snapshot = emptyDashboard(null, snapshot.today.date);
  const { container } = render(account());
  expect(await screen.findByText("Your health profile is incomplete.")).toBeTruthy();
  const overview = within(container.querySelector('[data-dashboard-view="dashboard-main"]'));
  expect(overview.getByText("No weight measurement yet.")).toBeTruthy();
  expect(overview.getByText("No active nutrition plan.")).toBeTruthy();
  expect(overview.getByText("No meal plan for this day.")).toBeTruthy();
  expect(screen.queryByText("0 g")).toBeNull();
});

test.each([
  [401, "Your session could not be verified. Please sign in again.", 2],
  [503, "Your dashboard data could not be loaded.", 1],
])("handles HTTP %i without showing sensitive cards and recovers on retry", async (status, message, count) => {
  response = () => Response.json({ error: { code: "REQUEST_FAILED", message: "Private error details" } }, { status });
  const { container } = render(account());
  expect((await screen.findByRole("alert")).textContent).toBe(message);
  expect(screen.queryByText("No weight measurement yet.")).toBeNull();
  expect(screen.queryByText("Private error details")).toBeNull();
  expect(dashboardReads()).toHaveLength(count);
  if (status === 401) {
    expect(user.getIdToken).toHaveBeenCalledWith(true);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  } else {
    response = () => Response.json(snapshot);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    const overview = within(container.querySelector('[data-dashboard-view="dashboard-main"]'));
    expect(await overview.findByText("No weight measurement yet.")).toBeTruthy();
  }
});

test("discards a pending dashboard response when the account changes", async () => {
  const pending = Promise.withResolvers();
  response = () => pending.promise;
  const { rerender } = render(account());
  await act(async () => {});
  const oldRequest = dashboardReads()[0][1];
  const anotherUser = { ...user, uid: "second-account" };
  auth.currentUser = anotherUser;
  response = () => Response.json(snapshot);
  rerender(account(anotherUser));
  expect(oldRequest.signal.aborted).toBe(true);
  await act(async () => pending.resolve(Response.json({ ...snapshot, activePlan: { id: "1", title: "Previous account plan" } })));
  expect(await screen.findByText("No active nutrition plan.")).toBeTruthy();
  expect(screen.queryByText("Previous account plan")).toBeNull();
});

test("refreshes today's snapshot and weight history when Istanbul crosses midnight", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-11-23T20:59:00Z"));
    snapshot = emptyDashboard(profile, "2026-11-23");
    const { container } = render(account());
    await act(async () => {});
    expect(container.querySelector(".dashboard-date").dateTime).toBe("2026-11-23");
    vi.setSystemTime(new Date("2026-11-23T21:00:00Z"));
    snapshot = emptyDashboard(profile, "2026-11-24");
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(container.querySelector(".dashboard-date").dateTime).toBe("2026-11-24");
    expect(dashboardReads()).toHaveLength(2);
    expect(fetchApi.mock.calls.filter(([url]) => url.pathname === "/api/v1/weights")).toHaveLength(2);
  } finally {
    vi.useRealTimers();
  }
});

test("refreshes chart history when the dashboard detects a newer measurement", async () => {
  vi.useFakeTimers();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  try {
    vi.setSystemTime(new Date("2026-11-23T20:59:00Z"));
    const original = { id: "45", userId, weightKg: 83.5, measuredAt: "2026-11-23T14:00:00Z" };
    snapshot = emptyDashboard(profile, "2026-11-23");
    snapshot.latestWeight = original;
    snapshot.metrics.currentWeightKg = original.weightKg;
    measurements = [original];
    const { container } = render(account());
    await act(async () => {});

    vi.setSystemTime(new Date("2026-11-23T21:01:00Z"));
    const latest = { id: "46", userId, weightKg: 81, measuredAt: "2026-11-23T21:00:00Z" };
    snapshot.today.date = snapshot.adherence.checkDate = "2026-11-24";
    snapshot.latestWeight = latest;
    snapshot.metrics.currentWeightKg = latest.weightKg;
    measurements = [original, latest];
    await act(async () => window.dispatchEvent(new Event("focus")));
    window.history.replaceState(null, "", "/#weight-goal");
    await act(async () => window.dispatchEvent(new Event("hashchange")));
    const chartValues = container.querySelector(".weight-chart-values");
    expect(chartValues.textContent).toContain("November 24, 2026");
    expect(chartValues.textContent).toContain("81 kg");
  } finally {
    delete HTMLElement.prototype.scrollIntoView;
    vi.useRealTimers();
  }
});

test("labels retained dashboard cards after a 503 and clears them on a 401 retry", async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-11-23T20:59:00Z"));
    snapshot = emptyDashboard(profile, "2026-11-23");
    const { container } = render(account());
    await act(async () => {});
    const overview = within(container.querySelector('[data-dashboard-view="dashboard-main"]'));
    expect(overview.getByText("No weight measurement yet.")).toBeTruthy();

    response = () => Response.json({ error: { code: "SERVICE_UNAVAILABLE" } }, { status: 503 });
    vi.setSystemTime(new Date("2026-11-23T21:00:00Z"));
    await act(async () => window.dispatchEvent(new Event("focus")));
    expect(overview.getByRole("alert").textContent).toBe(
      "Dashboard cards could not be refreshed. Showing the last loaded data.",
    );
    expect(overview.getByText("No weight measurement yet.")).toBeTruthy();

    response = () => Response.json({ error: { code: "UNAUTHORIZED" } }, { status: 401 });
    await act(async () => fireEvent.click(overview.getByRole("button", { name: "Try again" })));
    expect(screen.getByRole("alert").textContent).toBe("Your session could not be verified. Please sign in again.");
    expect(overview.queryByText("No weight measurement yet.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(user.getIdToken).toHaveBeenCalledWith(true);
  } finally {
    vi.useRealTimers();
  }
});

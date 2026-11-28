// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiClient } from "../services/apiClient";
import i18n from "../services/i18n";
import Dashboard from "./Dashboard";
import AdherenceTracker from "./AdherenceTracker";
import DailyCheckIn from "./DailyCheckIn";
import DashboardCalendar from "./DashboardCalendar";
import WeightTrend from "./WeightTrend";
import { getCalendarToday } from "./calendarDates";

beforeEach(async () => {
  window.history.replaceState(null, "", "/");
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("a new user sees empty states without sample measurements or consumption cards", () => {
  const { container } = render(<Dashboard user={{ uid: "new-user", displayName: "Test User" }} />);

  expect(screen.getByText("Your health profile is incomplete.")).toBeTruthy();
  expect(screen.getByText("No weight measurement yet.")).toBeTruthy();
  expect(screen.getByText("No active nutrition plan.")).toBeTruthy();
  expect(container.textContent).not.toMatch(/72 kg|1,420|2,300|sample data|water intake|calories remaining/i);
  expect(screen.queryByText(/current streak/i)).toBeNull();
  expect(within(container.querySelector("#calendar")).queryByText("Sample record")).toBeNull();
  expect(container.querySelector(".dashboard-calendar-grid .dashboard-calendar-record-dot")).toBeNull();
});

test("loading and failed requests do not render previously supplied health data", () => {
  const data = { profile: { weightKg: 83 }, activePlan: { title: "Synthetic plan" }, streakDays: 2 };
  const { rerender } = render(<Dashboard data={data} />);
  expect(screen.getByText("Synthetic plan")).toBeTruthy();

  rerender(<Dashboard data={data} status="loading" />);
  expect(screen.getByRole("status").textContent).toBe("Loading your dashboard…");
  expect(screen.queryByText("Synthetic plan")).toBeNull();

  rerender(<Dashboard data={data} status="error" />);
  expect(screen.getByRole("alert").textContent).toBe("Your dashboard data could not be loaded.");
  expect(screen.queryByText("Synthetic plan")).toBeNull();
});

test("a populated profile can have no weight or active plan, and a supplied zero streak is shown", () => {
  const { rerender } = render(<Dashboard data={{ profile: { heightCm: 181, weightKg: null } }} />);
  expect(screen.queryByText("Your health profile is incomplete.")).toBeNull();
  expect(screen.getByText("No weight measurement yet.")).toBeTruthy();
  expect(screen.getByText("No active nutrition plan.")).toBeTruthy();

  rerender(<Dashboard data={{ profile: { heightCm: 181, weightKg: 83 }, activePlan: { title: "Synthetic plan" }, adherence: { todayStatus: "unanswered", streakCount: 0 } }} />);
  expect(screen.getByText("Synthetic plan")).toBeTruthy();
  expect(screen.getByText("Current streak: 0 days")).toBeTruthy();
  expect(screen.queryByText("No weight measurement yet.")).toBeNull();
});

test("adherence shows the current plan cycle and keeps previous-cycle answers out of it", () => {
  const history = [
    { date: "2026-12-26", planId: null, dayNumber: null, followedPlan: null },
    { date: "2026-12-27", planId: "1", dayNumber: 16, followedPlan: null },
    { date: "2026-12-28", planId: "1", dayNumber: 17, followedPlan: false },
    { date: "2026-12-29", planId: "1", dayNumber: 18, followedPlan: null },
    { date: "2026-12-30", planId: "2", dayNumber: 20, followedPlan: true },
    { date: "2026-12-31", planId: "2", dayNumber: 21, followedPlan: true },
    { date: "2027-01-01", planId: "2", dayNumber: 1, followedPlan: null },
  ];
  const today = { ...history.at(-1), meals: [] };
  render(<AdherenceTracker today={today} history={history} activePlan={{ id: "2" }} streakCount={2} />);

  expect(screen.queryByRole("region", { name: "Last 7 days" })).toBeNull();
  const cycle = screen.getByRole("region", { name: "Current plan cycle" });
  const days = within(cycle).getAllByRole("listitem");
  expect(days).toHaveLength(21);
  expect(days[0].getAttribute("aria-current")).toBe("date");
  expect(days[0].dataset.status).toBe("unanswered");
  expect(days[0].textContent).toContain("Day 1, January 1, 2027: Unanswered");
  expect(days[20].dataset.status).toBe("upcoming");
  expect(days.filter((day) => day.dataset.status === "yes")).toHaveLength(0);
  expect(screen.getByText("Answer today's check-in to start tracking.")).toBeTruthy();
  expect(screen.getByText("2 days")).toBeTruthy();
  // The plan repeats: on day 1 the cycle starts over again in 21 days.
  expect(screen.getByText("Next cycle in")).toBeTruthy();
  expect(screen.getByText("21 days")).toBeTruthy();
});

test("the cycle keeps earlier answers, ends when the replacement takes effect and reports the share followed", () => {
  const history = Array.from({ length: 21 }, (_, index) => ({
    date: `2026-12-${index + 11}`,
    planId: index < 15 ? "1" : "2",
    dayNumber: index < 15 ? index + 7 : index - 14,
    followedPlan: { 14: true, 15: false, 20: true }[index] ?? null,
  }));
  render(<AdherenceTracker today={{ ...history.at(-1), meals: [] }} activePlan={{ id: "3", activeFrom: "2027-01-01" }}
    history={history} streakCount={1} />);

  const cycle = within(screen.getByRole("region", { name: "Current plan cycle" })).getAllByRole("listitem");
  expect(cycle.slice(0, 7).map((day) => day.dataset.status)).toEqual(["no", "unanswered", "unanswered", "unanswered", "unanswered", "yes", "noPlan"]);
  expect(cycle[5].getAttribute("aria-current")).toBe("date");
  expect(screen.getByText("50%")).toBeTruthy();
  expect(screen.getByText("Followed on 1 of 2 answered days.")).toBeTruthy();
});

test("chart keeps the latest API-ordered reading on each Istanbul date and respects gaps in time", () => {
  const { container } = render(<WeightTrend currentWeightKg={81} goal={{ targetWeightKg: 79 }} measurements={[
    { measuredAt: "2020-01-01T21:00:00Z", weightKg: 85 },
    { measuredAt: "2020-01-02T15:00:00Z", weightKg: 84 },
    { measuredAt: "2020-01-02T15:00:00Z", weightKg: 83 },
    { measuredAt: "2020-01-03T08:00:00Z", weightKg: 82 },
    { measuredAt: "2020-01-06T08:00:00Z", weightKg: 81 },
  ]} />);
  const points = Array.from(container.querySelectorAll(".weight-chart-point"));
  expect(points.map((point) => point.style.left)).toEqual(["0%", "25%", "100%"]);
  const values = container.querySelector(".weight-chart-values ul");
  expect(Array.from(values.children, (item) => [...item.children].map((cell) => cell.textContent))).toEqual([
    ["January 2, 2020", "83 kg"],
    ["January 3, 2020", "82 kg"],
    ["January 6, 2020", "81 kg"],
  ]);
});

test("a single recorded day is centered and an empty weight history has no plotted value", () => {
  const { container, rerender } = render(<WeightTrend measurements={[]} />);
  expect(screen.getByText("Record a measurement to see your trend.")).toBeTruthy();
  expect(container.querySelector(".weight-chart-point")).toBeNull();

  rerender(<WeightTrend measurements={[{ measuredAt: "2020-01-01T21:00:00Z", weightKg: 80 }]} />);
  expect(container.querySelector(".weight-chart-point").style.left).toBe("50%");
  expect(container.querySelectorAll(".weight-chart-point")).toHaveLength(1);
});

test("the chart keeps earlier ISO years valid when converting recorded timestamps to Istanbul dates", () => {
  const { container } = render(<WeightTrend measurements={[{ measuredAt: "0999-12-30T12:00:00Z", weightKg: 80 }]} />);
  expect(container.querySelector(".weight-chart-values time").dateTime).toBe("0999-12-30");
});

test("calendar marks only supplied dates and shows an empty day on selection", () => {
  render(<DashboardCalendar
    today={new Date("2026-11-21T00:00:00Z")}
    onRefreshToday={() => {}}
    summaries={{ "2026-11-21": { weightKg: 83.5 } }}
  />);

  expect(screen.getByRole("button", { name: /november 21, 2026, weight recorded/i })).toBeTruthy();
  expect(screen.getByText("83.5 kg")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /november 20, 2026/i }));
  expect(screen.getByText("No records for this day.")).toBeTruthy();
  expect(screen.queryByText("83.5 kg")).toBeNull();
});

function savedAccount(overrides = {}) {
  return {
    disabled: false,
    retryDisabled: false,
    goalUnavailable: false,
    historyFailed: false,
    saveProfile: vi.fn(async () => {}),
    saveGoal: vi.fn(async () => {}),
    saveWeight: vi.fn(async () => {}),
    deleteWeight: vi.fn(async () => {}),
    ...overrides,
  };
}

const savedProfile = {
  userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", sexForCalculation: "male",
  weightKg: 83, maintenanceCaloriesKcal: 2300,
};

test("the goal view shows saved account data and needs account edits to render", () => {
  const data = {
    profile: savedProfile,
    goal: { goalType: "weight_loss", targetWeightKg: 75, goalStartWeightKg: 87, remainingWeightKg: 8, goalReached: false },
    measurements: [],
  };
  window.history.replaceState(null, "", "/#weight-goal");
  const { container, rerender } = render(<Dashboard user={{ uid: "account-user" }} data={data} />);
  const goalView = container.querySelector('[data-dashboard-view="weight-goal"]');
  expect(goalView.children).toHaveLength(0);

  rerender(<Dashboard user={{ uid: "account-user" }} data={data} accountEdits={savedAccount()} />);
  const card = within(screen.getByRole("region", { name: "Current weight" }));
  expect(card.getByText("75 kg")).toBeTruthy();
  expect(card.getByText("8 kg to go")).toBeTruthy();
  // The goal started at 87 kg, so 4 of the 12 kg are done.
  expect(card.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("33");
  expect(screen.getByRole("button", { name: /Goal: Lose weight/ })).toBeTruthy();
  expect(screen.queryByLabelText("Excluded foods")).toBeNull();
  expect(container.querySelector("#height-cm")).toBeNull();
  expect(container.textContent).not.toMatch(/for this session|this session only/i);
});

test("a new measurement is typed directly and saved with the current time by default", async () => {
  const edits = savedAccount();
  window.history.replaceState(null, "", "/#weight-goal");
  render(<Dashboard data={{ profile: savedProfile, goal: null, measurements: [] }} accountEdits={edits} />);
  const weight = screen.getByRole("textbox", { name: "Measurement (kg)" });
  expect(weight.readOnly).toBe(false);
  expect(weight.placeholder).toBe("83");
  expect(screen.queryByLabelText("Measurement date and time")).toBeNull();

  fireEvent.change(weight, { target: { value: "87.555" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(screen.getByRole("alert").textContent).toBe("Enter a weight between 0.01 and 999.99 kg with at most two decimal places.");
  expect(edits.saveWeight).not.toHaveBeenCalled();

  fireEvent.change(weight, { target: { value: "82,4" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Save" })));
  expect(edits.saveWeight).toHaveBeenCalledExactlyOnceWith({ id: undefined, weightKg: 82.4, measuredAt: undefined });
  expect(screen.getByRole("status").textContent).toContain("Weight added.");

  fireEvent.click(screen.getByRole("button", { name: "Change the measurement time" }));
  expect(screen.getByLabelText("Measurement date and time")).toBeTruthy();
});

test("the profile dialog edits every sign-up detail and saves a new weight before the profile", async () => {
  const calls = [];
  const edits = savedAccount({
    saveWeight: vi.fn(async (fields) => { calls.push(["weight", fields]); }),
    saveProfile: vi.fn(async (fields) => { calls.push(["profile", fields]); }),
  });
  const data = { profile: savedProfile, goal: { goalType: "weight_loss", targetWeightKg: 75 }, measurements: [] };
  render(<Dashboard user={{ uid: "dialog-user", displayName: "Dialog User" }} data={data} accountEdits={edits} />);

  fireEvent.click(screen.getByRole("button", { name: "Open the account menu for Dialog User" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit profile" }));
  expect(dialog.getByLabelText("Date of birth").value).toBe("2000-01-01");
  expect(dialog.getByRole("radio", { name: "Male" }).checked).toBe(true);
  expect(dialog.getByLabelText("Height (cm)").value).toBe("181");
  expect(dialog.getByLabelText("Current weight (kg)").value).toBe("83");
  expect(dialog.getByLabelText("Activity level").value).toBe("sedentary");
  expect(dialog.getByRole("radio", { name: /Lose weight/ }).checked).toBe(true);
  expect(dialog.getByLabelText("Target weight (kg)").value).toBe("75");
  expect(dialog.queryByLabelText("Excluded foods")).toBeNull();

  fireEvent.change(dialog.getByLabelText("Target weight (kg)"), { target: { value: "84" } });
  fireEvent.click(dialog.getByRole("button", { name: "Save changes" }));
  expect(dialog.getByRole("alert").textContent).toBe("For weight loss, your target weight must be lower than your current weight.");
  expect(calls).toEqual([]);

  fireEvent.change(dialog.getByLabelText("Current weight (kg)"), { target: { value: "82.5" } });
  fireEvent.change(dialog.getByLabelText("Target weight (kg)"), { target: { value: "74" } });
  fireEvent.change(dialog.getByLabelText("Activity level"), { target: { value: "very_active" } });
  await act(async () => fireEvent.click(dialog.getByRole("button", { name: "Save changes" })));
  expect(calls).toEqual([
    ["weight", { weightKg: 82.5 }],
    ["profile", { activityLevel: "very_active", targetWeightKg: 74 }],
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Your profile has been updated.");
});

test("the profile dialog closes with Escape without saving and maintenance needs no target", async () => {
  const edits = savedAccount();
  const data = { profile: savedProfile, goal: { goalType: "weight_loss", targetWeightKg: 75 }, measurements: [] };
  window.history.replaceState(null, "", "/#weight-goal");
  render(<Dashboard user={{ uid: "dialog-user" }} data={data} accountEdits={edits} />);
  const badge = screen.getByRole("button", { name: /Goal: Lose weight/ });
  badge.focus();
  fireEvent.click(badge);
  const dialog = screen.getByRole("dialog", { name: "Edit profile" });
  expect(document.activeElement).toBe(within(dialog).getByLabelText("Date of birth"));
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(badge);

  fireEvent.click(badge);
  const reopened = within(screen.getByRole("dialog", { name: "Edit profile" }));
  fireEvent.click(reopened.getByRole("radio", { name: /Maintain weight/ }));
  expect(reopened.queryByLabelText("Target weight (kg)")).toBeNull();
  await act(async () => fireEvent.click(reopened.getByRole("button", { name: "Save changes" })));
  expect(edits.saveWeight).not.toHaveBeenCalled();
  expect(edits.saveProfile).toHaveBeenCalledExactlyOnceWith({ goalType: "maintenance", targetWeightKg: null });
});

test("both views show the saved calorie target and the maintenance difference", () => {
  const data = {
    profile: savedProfile,
    goal: { goalType: "weight_loss", targetWeightKg: 75 },
    targetCaloriesKcal: 2050,
    measurements: [],
  };
  const { container } = render(<Dashboard data={data} accountEdits={savedAccount()} />);
  const overview = within(container.querySelector('[data-dashboard-view="dashboard-main"]'));
  expect(overview.getByRole("article", { name: "Daily calorie target" }).textContent).toContain("2,050 kcal");
  const energy = within(screen.getByRole("region", { name: "Daily energy", hidden: true }));
  expect(energy.getByText("2,300 kcal")).toBeTruthy();
  expect(energy.getByText("−250 kcal")).toBeTruthy();
});

test("calendar separates a failed request from an empty plan and retries the selected month", async () => {
  const request = vi.spyOn(apiClient, "request")
    .mockRejectedValueOnce(new Error("Synthetic network failure"))
    .mockResolvedValueOnce({ days: [{ date: "2026-11-21", planId: null, meals: [] }] });

  render(<DashboardCalendar today={new Date("2026-11-21T00:00:00Z")} isVisible />);
  expect(screen.getByText("Loading your meal plan…")).toBeTruthy();
  expect(await screen.findByText("The meal plan could not be loaded.")).toBeTruthy();
  expect(screen.queryByText("No meal plan for this day.")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText("No meal plan for this day.")).toBeTruthy();
  expect(request.mock.calls.map(([path]) => path)).toEqual([
    "/calendar?from=2026-11-01&to=2026-11-30",
    "/calendar?from=2026-11-01&to=2026-11-30",
  ]);
});

test("calendar renders saved meal details and distinguishes unknown nutrition from zero", async () => {
  vi.spyOn(apiClient, "request").mockResolvedValue({
    days: [{
      date: "2026-11-21",
      planId: "1",
      dayNumber: 3,
      calorieTargetKcal: null,
      proteinTargetG: 35.5,
      meals: [
        { mealType: "lunch", title: "Lentil bowl", description: "Served warm", portionDescription: "One bowl", caloriesKcal: 420, proteinG: null },
        { mealType: "snack", title: "Apple", caloriesKcal: null, proteinG: 0 },
      ],
    }],
  });

  render(<DashboardCalendar today={new Date("2026-11-21T00:00:00Z")} isVisible />);
  const summary = within(screen.getByRole("region", { name: "Daily summary" }));
  expect(await summary.findByRole("heading", { name: "Program day 3" })).toBeTruthy();
  expect(summary.getByText("35.5 g")).toBeTruthy();
  const [lunch, snack] = summary.getAllByRole("listitem").map((item) => within(item));
  for (const text of ["Lunch", "Lentil bowl", "Served warm", "One bowl", "420 kcal"]) {
    expect(lunch.getByText(text)).toBeTruthy();
  }
  expect(lunch.queryByText("Planned protein")).toBeNull();
  expect(snack.getByText("0 g")).toBeTruthy();
  expect(snack.queryByText("Planned calories")).toBeNull();
});

test("calendar aborts the previous month request and keeps the newly selected month", async () => {
  let completeNovember;
  const request = vi.spyOn(apiClient, "request")
    .mockImplementationOnce(() => new Promise((resolve) => { completeNovember = resolve; }))
    .mockResolvedValueOnce({ days: [{ date: "2026-12-01", planId: null, meals: [] }] });

  render(<DashboardCalendar today={new Date("2026-11-21T00:00:00Z")} isVisible />);
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  expect(request.mock.calls[0][1].signal.aborted).toBe(true);
  expect(await screen.findByText("No meal plan for this day.")).toBeTruthy();

  await act(async () => {
    completeNovember({ days: [{ date: "2026-11-21", planId: "1", dayNumber: 1, meals: [] }] });
  });
  expect(screen.getByRole("heading", { name: "December 2026" })).toBeTruthy();
  expect(screen.getByText("No meal plan for this day.")).toBeTruthy();
});

test("calendar reloads the same month on tab return, day selection, and back to today", async () => {
  const makeDay = (date, title) => ({
    date, planId: title ? "1" : null, dayNumber: title ? 1 : null,
    meals: title ? [{ mealType: "breakfast", title }] : [],
  });
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce({ days: [makeDay("2026-11-21")] })
    .mockResolvedValueOnce({ days: [makeDay("2026-11-21", "Activated breakfast")] })
    .mockResolvedValueOnce({ days: [makeDay("2026-11-22", "Replacement lunch")] })
    .mockResolvedValueOnce({ days: [makeDay("2026-11-21", "Replacement breakfast")] });

  render(<DashboardCalendar today={new Date("2026-11-21T00:00:00Z")} onRefreshToday={() => {}} isVisible />);
  expect(await screen.findByText("No meal plan for this day.")).toBeTruthy();

  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  fireEvent.focus(window);
  expect(await screen.findByText("Activated breakfast")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /November 22, 2026/ }));
  expect(await screen.findByText("Replacement lunch")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(await screen.findByText("Replacement breakfast")).toBeTruthy();
  expect(screen.queryByText("Activated breakfast")).toBeNull();
  expect(request.mock.calls.map(([path]) => path)).toEqual(Array(4).fill("/calendar?from=2026-11-01&to=2026-11-30"));
});

test("dashboard provides a nutrition plan view", () => {
  render(<Dashboard user={{ uid: "plan-view", displayName: "Member" }} />);
  expect(screen.getByRole("link", { name: "Nutrition Plans" }).getAttribute("href")).toBe("#nutrition-plans");
});

test("nutrition plan history retries a failed load and discards the previous account's pending details", async ({ onTestFinished }) => {
  window.history.replaceState(null, "", "/#nutrition-plans");
  const oldDetail = Promise.withResolvers();
  HTMLElement.prototype.scrollIntoView = vi.fn();
  onTestFinished(() => { delete HTMLElement.prototype.scrollIntoView; });
  const request = vi.spyOn(apiClient, "request")
    .mockRejectedValueOnce(new Error("Synthetic network failure"))
    .mockResolvedValueOnce({ plans: [{ id: "7", status: "archived", title: "First account plan" }], nextBeforeId: null })
    .mockReturnValueOnce(oldDetail.promise)
    .mockResolvedValueOnce({ plans: [], nextBeforeId: null });

  const { rerender } = render(<Dashboard user={{ uid: "first-account" }} />);
  expect((await screen.findByRole("alert")).textContent).toBe("Your plans could not be loaded.");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  fireEvent.click(await screen.findByRole("button", { name: "Open First account plan" }));

  rerender(<Dashboard user={{ uid: "second-account" }} />);
  expect(request.mock.calls[2][1].signal.aborted).toBe(true);
  await act(async () => oldDetail.resolve({ plan: { id: "7", title: "Private details", status: "archived", days: [] } }));
  expect(await screen.findByText("You have no saved plans yet.")).toBeTruthy();
  expect(screen.queryByText("First account plan")).toBeNull();
  expect(screen.queryByText("Private details")).toBeNull();
});

function todayEntry(overrides = {}) {
  const date = getCalendarToday().toISOString().slice(0, 10);
  return { date, planId: "1", dayNumber: 1, meals: [], ...overrides };
}

test("the calendar shows today's check-in as a link to My Goal instead of answer buttons", async () => {
  const today = getCalendarToday();
  const date = today.toISOString().slice(0, 10);
  vi.spyOn(apiClient, "request").mockResolvedValueOnce({ days: [{ date, planId: "1", dayNumber: 1, followedPlan: null, meals: [] }] });
  render(<DashboardCalendar today={today} checkInStatus="unanswered" isVisible />);
  const status = await screen.findByRole("link", { name: "Daily check-in: Unanswered" });
  expect(status.getAttribute("href")).toBe("#weight-goal");
  expect(screen.queryByRole("button", { name: "Yes", exact: true })).toBeNull();
  expect(screen.queryByRole("button", { name: "No", exact: true })).toBeNull();
  expect(screen.queryByText(/underlined/i)).toBeNull();
  expect(screen.getByRole("button", { name: /Program day 1, Unanswered$/ }).getAttribute("aria-current")).toBe("date");
});

test("My Goal sends today's answer with the plan and date it shows, then refreshes the dashboard", async () => {
  const onSaved = vi.fn();
  const today = todayEntry();
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce({ checkIn: { checkDate: today.date, planId: "1", planDayNumber: 1, followedPlan: false } });
  render(<DailyCheckIn today={today} status="unanswered" onSaved={onSaved} />);
  expect(screen.getByText("Unanswered")).toBeTruthy();
  const no = screen.getByRole("button", { name: "No, I didn't" });
  await act(async () => fireEvent.click(no));
  expect(request.mock.calls[0]).toEqual(["/check-ins/today", {
    method: "PUT", body: { followedPlan: false, expected: { checkDate: today.date, planId: "1" } },
  }]);
  expect(no.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Yes, I did" }).getAttribute("aria-pressed")).toBe("false");
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test("My Goal keeps the confirmed answer when a check-in response is invalid", async () => {
  const onSaved = vi.fn();
  const today = todayEntry();
  vi.spyOn(apiClient, "request").mockResolvedValueOnce({ checkIn: { checkDate: today.date, planId: "1", followedPlan: true } });
  render(<DailyCheckIn today={today} status="yes" onSaved={onSaved} />);
  const no = screen.getByRole("button", { name: "No, I didn't" });
  await act(async () => fireEvent.click(no));
  expect(screen.getByRole("alert").textContent).toBe("The check-in could not be saved.");
  expect(screen.getByRole("button", { name: "Yes, I did" }).getAttribute("aria-pressed")).toBe("true");
  expect(no.getAttribute("aria-pressed")).toBe("false");
  expect(onSaved).not.toHaveBeenCalled();
});

test("My Goal reloads the dashboard when a stale check-in is rejected", async () => {
  const onSaved = vi.fn();
  vi.spyOn(apiClient, "request")
    .mockRejectedValueOnce(Object.assign(new Error("Stale context"), { code: "CHECK_IN_CONTEXT_CHANGED" }));
  const { rerender } = render(<DailyCheckIn today={todayEntry()} status="unanswered" onSaved={onSaved} />);
  const yes = screen.getByRole("button", { name: "Yes, I did" });
  await act(async () => fireEvent.click(yes));
  expect(screen.getByRole("alert").textContent).toMatch(/The date or meal plan changed/);
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(yes.getAttribute("aria-pressed")).toBe("false");
  rerender(<DailyCheckIn today={todayEntry({ planId: "2", dayNumber: 2 })} status="unanswered" onSaved={onSaved} />);
  expect(screen.getByText(/^Day 2 · /)).toBeTruthy();
});

test("My Goal explains how to check in when no plan applies today", () => {
  render(<DailyCheckIn today={todayEntry({ planId: null, dayNumber: null })} status="unanswered" />);
  expect(screen.queryByRole("button", { name: "Yes, I did" })).toBeNull();
  expect(screen.getByText(/No plan applies today/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Nutrition Plans" }).getAttribute("href")).toBe("#nutrition-plans");
});

test("choosing a menu link opens that view at the top of the page and marks it as current", () => {
  const page = document.scrollingElement ?? document.documentElement;
  const scrolls = [];
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
  Object.defineProperty(page, "scrollTop", { configurable: true, get: () => 0, set: (value) => scrolls.push(value) });
  try {
    render(<Dashboard user={{ uid: "scroll-user" }} data={{ profile: {} }} />);
    scrolls.length = 0;
    act(() => {
      window.history.pushState(null, "", "/#calendar");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(scrolls).toEqual([0]);
    expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Overview" }).getAttribute("aria-current")).toBeNull();
    expect(document.activeElement.id).toBe("dashboard-main");
  } finally {
    delete page.scrollTop;
    if (descriptor) Object.defineProperty(Element.prototype, "scrollTop", descriptor);
  }
});

test("the account menu switches the language and closes with Escape", async () => {
  render(<Dashboard user={{ uid: "menu-user", displayName: "Menu User" }} data={{ profile: {} }} />);
  const trigger = screen.getByRole("button", { name: "Open the account menu for Menu User" });
  fireEvent.click(trigger);
  const turkish = screen.getByRole("button", { name: "Türkçe" });
  expect(screen.getByRole("button", { name: "English" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Edit profile" }).disabled).toBe(true);
  await act(async () => fireEvent.click(turkish));
  expect(screen.getByRole("link", { name: "Genel Bakış" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Türkçe" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.getByRole("button", { name: "Menu User için hesap menüsünü aç" }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: "Çıkış Yap" })).toBeNull();
});

test("an assistant plan change opens the nutrition plan view with a reviewable preview", async ({ onTestFinished }) => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  onTestFinished(() => { delete HTMLElement.prototype.scrollIntoView; });
  window.history.replaceState(null, "", "/#assistant");
  const days = Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ mealType: "lunch", title: "Bean salad", caloriesKcal: 410 }],
  }));
  const request = vi.spyOn(apiClient, "request").mockImplementation(async (path, options = {}) => {
    if (path === "/ai/conversations") return { conversations: [{ id: "7", title: "Budget" }] };
    if (path.startsWith("/ai/conversations/7/messages?")) return { messages: [], nextAfterSequence: null };
    if (path === "/ai/conversations/7/messages") {
      const base = { requestId: options.body.requestId, status: "completed" };
      return {
        userMessage: { ...base, id: "1", role: "user", sequenceNumber: 1, content: options.body.content },
        assistantMessage: { ...base, id: "2", role: "assistant", sequenceNumber: 2, content: "Here are cheaper swaps." },
        planRevision: { changeRequest: "Make the plan budget friendly for a student." },
      };
    }
    if (path === "/plans") return { plans: [], nextBeforeId: null };
    if (path === "/ai/plan-proposals") return { plan: { title: "Student budget plan", days }, sourceReferences: [] };
    return new Promise(() => {});
  });
  render(<Dashboard user={{ uid: "budget-user" }} data={{ profile: {} }} />);
  await screen.findByText("Ask your first question.");
  fireEvent.change(screen.getByRole("textbox", { name: "Message" }), { target: { value: "I'm a student" } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
  fireEvent.click(await screen.findByRole("button", { name: "Prepare this plan change" }));
  expect(await screen.findByRole("heading", { name: "Student budget plan" })).toBeTruthy();
  expect(window.location.hash).toBe("#nutrition-plans");
  expect(request).toHaveBeenCalledWith("/ai/plan-proposals", expect.objectContaining({
    body: { locale: "en", changeRequest: "Make the plan budget friendly for a student." },
  }));
  expect(screen.getAllByText("410 kcal").length).toBeGreaterThan(0);
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiClient } from "../services/apiClient";
import i18n from "../services/i18n";
import Dashboard from "./Dashboard";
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

test("adherence shows seven local dates and keeps previous-cycle answers out of the new cycle", () => {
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
  render(<Dashboard data={{
    today,
    activePlan: { id: "2" },
    adherence: { todayStatus: "unanswered", streakCount: 2, history },
  }} />);

  const week = screen.getByRole("region", { name: "Last 7 days" });
  expect(within(week).getAllByRole("listitem")).toHaveLength(7);
  expect(week.textContent).toContain("No plan");
  expect(week.textContent).toContain("Unanswered");
  expect(week.textContent).toContain("No");
  expect(week.textContent).toContain("Yes");
  const cycle = screen.getByRole("region", { name: "Current 21-day cycle" });
  const days = within(cycle).getAllByRole("listitem");
  expect(days).toHaveLength(21);
  expect(days[0].getAttribute("aria-current")).toBe("date");
  expect(days[0].textContent).toContain("Unanswered");
  expect(days[20].textContent).toContain("Upcoming");
  expect(cycle.textContent).not.toContain("Yes");
  expect(screen.getByText("Current streak: 2 days")).toBeTruthy();
});

test("the current cycle keeps earlier answers and ends when the replacement takes effect", () => {
  const history = Array.from({ length: 21 }, (_, index) => ({
    date: `2026-12-${index + 11}`,
    planId: index < 15 ? "1" : "2",
    dayNumber: index < 15 ? index + 7 : index - 14,
    followedPlan: { 14: true, 15: false, 20: true }[index] ?? null,
  }));
  render(<Dashboard data={{
    today: { ...history.at(-1), meals: [] },
    activePlan: { id: "3", activeFrom: "2027-01-01" },
    adherence: { todayStatus: "yes", streakCount: 1, history },
  }} />);

  const week = within(screen.getByRole("region", { name: "Last 7 days" })).getAllByRole("listitem");
  const cycle = within(screen.getByRole("region", { name: "Current 21-day cycle" })).getAllByRole("listitem");
  expect(week.map((day) => day.dataset.status)).toEqual(["yes", "no", "unanswered", "unanswered", "unanswered", "unanswered", "yes"]);
  expect(cycle.slice(0, 7).map((day) => day.dataset.status)).toEqual(["no", "unanswered", "unanswered", "unanswered", "unanswered", "yes", "noPlan"]);
  expect(cycle[5].getAttribute("aria-current")).toBe("date");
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

test("the goal view edits only saved account data and offers no session-only path", () => {
  const data = {
    profile: { userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", weightKg: 83 },
    goal: { goalType: "weight_loss", targetWeightKg: 75 },
    measurements: [],
  };
  const { container, rerender } = render(<Dashboard user={{ uid: "account-user" }} data={data} />);
  const goalView = container.querySelector('[data-dashboard-view="weight-goal"]');
  expect(goalView.children).toHaveLength(0);
  expect(screen.queryByText("Apply Weight and Goal")).toBeNull();

  rerender(<Dashboard user={{ uid: "account-user" }} data={data} accountEdits={savedAccount()} />);
  const currentWeight = screen.getByLabelText("Current weight (kg)");
  expect(currentWeight.value).toBe("83");
  expect(currentWeight.readOnly).toBe(true);
  expect(screen.getByLabelText("Target weight (kg)").value).toBe("75");
  expect(screen.getByRole("textbox", { name: "Height (cm)", hidden: true }).value).toBe("181");
  expect(screen.queryByLabelText("Goal strategy")).toBeNull();
  expect(container.querySelector("#height-cm")).toBeNull();
  expect(container.textContent).not.toMatch(/for this session|this session only/i);
});

test("a refresh preserves the same user's goal draft and fills untouched inputs from the response", () => {
  const user = { uid: "draft-user" };
  const edits = savedAccount();
  const profile = { userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", weightKg: 81 };
  const { rerender } = render(<Dashboard user={user} accountEdits={edits}
    data={{ profile, goal: null, measurements: [] }} />);
  fireEvent.change(screen.getByLabelText("Target weight (kg)"), { target: { value: "74" } });

  rerender(<Dashboard user={user} accountEdits={edits} data={{
    profile: { ...profile, weightKg: 80 },
    goal: { goalType: "weight_loss", targetWeightKg: 75 },
    measurements: [],
  }} />);

  expect(screen.getByLabelText("Current weight (kg)").value).toBe("80");
  expect(screen.getByLabelText("Target weight (kg)").value).toBe("74");
  expect(screen.getByRole("radio", { name: /lose weight/i, hidden: true }).checked).toBe(true);
});

test("both views use the saved calorie target and goal drafts wait for a matching server value", async () => {
  const edits = savedAccount();
  const data = {
    profile: { userId: "1", birthDate: "2000-01-01", heightCm: 181, activityLevel: "sedentary", weightKg: 83, maintenanceCaloriesKcal: 2300 },
    goal: { goalType: "weight_loss", targetWeightKg: 75 },
    targetCaloriesKcal: 2050,
    measurements: [],
  };
  const { container, rerender } = render(<Dashboard data={data} accountEdits={edits} />);
  const preview = container.querySelector(".goal-preview-calories output");
  const overview = within(container.querySelector('[data-dashboard-view="dashboard-main"]'));
  const targetWeight = screen.getByLabelText("Target weight (kg)");

  expect(overview.getByText("2,050")).toBeTruthy();
  expect(preview.textContent).toBe("2,050");
  fireEvent.change(targetWeight, { target: { value: "74" } });
  expect(preview.textContent).toBe("—");
  fireEvent.change(targetWeight, { target: { value: "75" } });
  expect(preview.textContent).toBe("2,050");

  fireEvent.change(targetWeight, { target: { value: "74" } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /save goal/i, hidden: true }));
  });
  expect(edits.saveGoal).toHaveBeenCalledExactlyOnceWith({ goalType: "weight_loss", targetWeightKg: 74 });
  expect(overview.getByText("2,050")).toBeTruthy();

  rerender(<Dashboard data={{ ...data, goal: { ...data.goal, targetWeightKg: 74 }, targetCaloriesKcal: 2000 }}
    accountEdits={edits} />);
  expect(preview.textContent).toBe("2,000");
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
  fireEvent.click(screen.getByRole("button", { name: "Back to today" }));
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
  fireEvent.click(screen.getByRole("button", { name: "Reload plans" }));
  fireEvent.click(await screen.findByRole("button", { name: "First account plan · Archived" }));

  rerender(<Dashboard user={{ uid: "second-account" }} />);
  expect(request.mock.calls[2][1].signal.aborted).toBe(true);
  await act(async () => oldDetail.resolve({ plan: { id: "7", title: "Private details", status: "archived", days: [] } }));
  expect(await screen.findByText("You have no saved plans yet.")).toBeTruthy();
  expect(screen.queryByText("First account plan")).toBeNull();
  expect(screen.queryByText("Private details")).toBeNull();
});

test("calendar applies a confirmed check-in while it revalidates the month", async () => {
  const today = getCalendarToday();
  const date = today.toISOString().slice(0, 10);
  const day = { date, planId: "1", dayNumber: 1, followedPlan: null, meals: [] };
  const revalidation = Promise.withResolvers();
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce({ days: [day] })
    .mockResolvedValueOnce({ checkIn: { checkDate: date, planId: "1", planDayNumber: 1, followedPlan: false } })
    .mockReturnValueOnce(revalidation.promise);

  render(<DashboardCalendar today={today} isVisible />);
  expect(await screen.findByText("Unanswered")).toBeTruthy();
  const no = screen.getByRole("button", { name: "No", exact: true });
  await act(async () => fireEvent.click(no));
  expect(request.mock.calls[1]).toEqual(["/check-ins/today", {
    method: "PUT", body: { followedPlan: false, expected: { checkDate: date, planId: "1" } },
  }]);
  expect(no.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: /Program day 1, No$/ })).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(3);
  await act(async () => revalidation.resolve({ days: [{ ...day, followedPlan: false }] }));
  expect(no.getAttribute("aria-pressed")).toBe("true");
});

test("calendar keeps the previously confirmed answer when a write response is invalid", async () => {
  const today = getCalendarToday();
  const date = today.toISOString().slice(0, 10);
  const response = { days: [{ date, planId: "1", dayNumber: 1, followedPlan: true, meals: [] }] };
  vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(response)
    .mockResolvedValueOnce({ checkIn: { checkDate: date, planId: "1", followedPlan: true } })
    .mockResolvedValueOnce(response);

  render(<DashboardCalendar today={today} isVisible />);
  const no = await screen.findByRole("button", { name: "No", exact: true });
  await act(async () => fireEvent.click(no));
  expect(screen.getByRole("alert").textContent).toBe("The check-in could not be saved.");
  expect(screen.getByRole("button", { name: "Yes", exact: true }).getAttribute("aria-pressed")).toBe("true");
  expect(no.getAttribute("aria-pressed")).toBe("false");
});

test("calendar retains a confirmed check-in when refreshing its month fails", async () => {
  const today = getCalendarToday();
  const date = today.toISOString().slice(0, 10);
  vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce({ days: [{ date, planId: "1", dayNumber: 1, followedPlan: null, meals: [] }] })
    .mockResolvedValueOnce({ checkIn: { checkDate: date, planId: "1", planDayNumber: 1, followedPlan: true } })
    .mockRejectedValueOnce(new Error("Synthetic refresh failure"));

  render(<DashboardCalendar today={today} isVisible />);
  const yes = await screen.findByRole("button", { name: "Yes", exact: true });
  await act(async () => fireEvent.click(yes));
  expect(await screen.findByText("The meal plan could not be refreshed.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Yes", exact: true }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: /Program day 1, Yes$/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});

test("calendar reloads the active plan when a stale check-in is rejected", async () => {
  const today = getCalendarToday();
  const date = today.toISOString().slice(0, 10);
  const day = { date, planId: "1", dayNumber: 1, followedPlan: null, meals: [] };
  vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce({ days: [day] })
    .mockRejectedValueOnce(Object.assign(new Error("Stale context"), { code: "CHECK_IN_CONTEXT_CHANGED" }))
    .mockResolvedValueOnce({ days: [{ ...day, planId: "2", dayNumber: 2 }] });

  render(<DashboardCalendar today={today} isVisible />);
  const yes = await screen.findByRole("button", { name: "Yes", exact: true });
  await act(async () => fireEvent.click(yes));
  expect(screen.getByRole("alert").textContent).toMatch(/The date or meal plan changed/);
  expect(screen.getByRole("heading", { name: "Program day 2" })).toBeTruthy();
  expect(yes.getAttribute("aria-pressed")).toBe("false");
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

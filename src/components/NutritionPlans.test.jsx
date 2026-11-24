// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiClient } from "../services/apiClient";
import i18n from "../services/i18n";
import NutritionPlans from "./NutritionPlans";

const archived = { id: "30", title: "Previous plan", status: "archived" };
const saved = { id: "31", title: "Saved plan", status: "saved" };
const paths = { history: "/plans", proposal: "/ai/plan-proposals", activate: "/plans/31/activate" };
const page = (plans = [], nextBeforeId = null) => ({ plans, nextBeforeId });
const failure = (code, status) => Object.assign(new Error("Synthetic failure"), { code, status });

function preview(title = "New plan") {
  return {
    plan: {
      title,
      days: Array.from({ length: 21 }, (_, index) => ({
        dayNumber: index + 1,
        meals: [
          {
            title: "Oat bowl", mealType: "breakfast", portionDescription: "One bowl",
            description: index === 0 ? "Serve warm" : null, fatG: 0,
          },
          { title: "Pear", mealType: "snack" },
        ],
      })),
    },
    sourceReferences: [],
  };
}

const button = (name) => screen.getByRole("button", { name });
const box = (name) => screen.getByRole("checkbox", { name });
const buttonClick = (name) => fireEvent.click(button(name));
const approve = () => fireEvent.click(box(/approve saving/i));
const requestChange = (value) =>
  fireEvent.change(screen.getByRole("textbox", { name: "What should change?" }), { target: { value } });

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("generation shows progress, handles timeouts and invalid responses, and renders a reviewed preview", async () => {
  const pending = Promise.withResolvers();
  const proposal = preview();
  proposal.plan.days[0].calorieTargetKcal = 1900;
  proposal.sourceReferences = [
    { title: "Reference", url: "https://example.test/nutrition" },
    { title: "Unsafe source", url: "javascript:void(0)" },
    { title: "Malformed source", url: "not a URL" },
  ];
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce({ plan: { title: "Incomplete plan", days: [] } })
    .mockResolvedValueOnce(proposal);
  render(<NutritionPlans />);

  await screen.findByText("You have no saved plans yet.");
  fireEvent.change(screen.getByRole("combobox", { name: "Dietary preference for this preview" }), {
    target: { value: "vegetarian" },
  });
  buttonClick("Generate a plan");
  expect(screen.getByText("Preparing your preview…")).toBeTruthy();
  expect(button("Generate a plan").disabled).toBe(true);
  await act(async () => pending.reject(failure("AI_TIMEOUT", 504)));
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("timed out");
  expect(document.activeElement).toBe(alert);
  buttonClick("Generate a plan");
  expect((await screen.findByRole("alert")).textContent).toContain("could not be prepared");
  buttonClick("Generate a plan");

  const heading = await screen.findByRole("heading", { name: "New plan" });
  expect(document.activeElement).toBe(heading);
  const firstDay = within(screen.getByRole("heading", { name: "Day 1", exact: true }).closest("section"));
  expect(firstDay.getByText("1,900 kcal")).toBeTruthy();
  expect(firstDay.getByText("Serve warm")).toBeTruthy();
  expect(firstDay.getByText("Portion · One bowl")).toBeTruthy();
  expect(firstDay.getByText("0 g")).toBeTruthy();
  expect(firstDay.queryByText("Carbohydrates")).toBeNull();
  expect(screen.getByRole("link", { name: "Reference" }).href).toBe("https://example.test/nutrition");
  expect(screen.queryByRole("link", { name: /Unsafe|Malformed/ })).toBeNull();
  expect(button("Save Plan").disabled).toBe(true);
  expect(request.mock.calls.slice(1).map(([path, { body }]) => [path, body])).toEqual(
    Array.from({ length: 3 }, () => [paths.proposal, { locale: "en", dietaryPreference: "vegetarian" }]),
  );
});

test("a failed history page retries its cursor and archived details can be revised by plan ID", async () => {
  const revised = preview("Revised archive");
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved], "31"))
    .mockResolvedValueOnce({ plans: null })
    .mockResolvedValueOnce(page([archived]))
    .mockResolvedValueOnce({ plan: { ...preview(archived.title).plan, ...archived } })
    .mockResolvedValueOnce(revised);
  render(<NutritionPlans />);

  fireEvent.click(await screen.findByRole("button", { name: "Load older plans" }));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");
  expect(button("Saved plan · Saved")).toBeTruthy();
  buttonClick("Reload plans");
  fireEvent.click(await screen.findByRole("button", { name: "Previous plan · Archived" }));
  await screen.findByRole("heading", { name: "Previous plan" });
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();

  fireEvent.click(screen.getByText("Choose days or meals (optional)"));
  const day1 = within(screen.getByRole("group", { name: "Day 1", exact: true }));
  const day2 = within(screen.getByRole("group", { name: "Day 2", exact: true }));
  fireEvent.click(day1.getByRole("checkbox", { name: "Pear" }));
  fireEvent.click(day1.getByRole("checkbox", { name: "Whole day" }));
  expect(day1.getByRole("checkbox", { name: "Pear" }).checked).toBe(false);
  expect(day1.getByRole("checkbox", { name: "Pear" }).disabled).toBe(true);
  const secondPear = day2.getByRole("checkbox", { name: "Pear" });
  fireEvent.click(secondPear);
  fireEvent.click(secondPear);
  expect(secondPear.checked).toBe(false);
  fireEvent.click(day2.getByRole("checkbox", { name: "Oat bowl" }));
  requestChange("  Replace breakfast and try a new first day.  ");
  buttonClick("Request changes");

  await screen.findByRole("heading", { name: "Revised archive" });
  expect(button("Save Plan").disabled).toBe(true);
  expect(request.mock.calls.map(([path]) => path)).toEqual([
    paths.history, "/plans?beforeId=31", "/plans?beforeId=31", "/plans/30", paths.proposal,
  ]);
  expect(request.mock.lastCall[1].body).toEqual({
    locale: "en", planId: "30", changeRequest: "Replace breakfast and try a new first day.",
    dayNumbers: [1], mealTargets: [{ dayNumber: 2, position: 1 }],
  });
});

test("revising a draft enforces the text limit and discards the previous approval", async () => {
  const original = preview();
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(original)
    .mockResolvedValueOnce(preview("Revised preview"));
  render(<NutritionPlans />);

  buttonClick("Generate a plan");
  await screen.findByRole("heading", { name: "New plan" });
  approve();
  requestChange("🥕".repeat(1001));
  buttonClick("Request changes");
  expect(screen.getByRole("alert").textContent).toContain("1 to 1,000 characters");
  expect(request).toHaveBeenCalledTimes(2);
  requestChange("🥕".repeat(1000));
  buttonClick("Request changes");
  await screen.findByRole("heading", { name: "Revised preview" });
  expect(button("Save Plan").disabled).toBe(true);
  expect(box(/approve saving/i).checked).toBe(false);
  expect(request.mock.lastCall[1].body).toEqual({
    locale: "en", changeRequest: "🥕".repeat(1000), currentPreview: original,
  });
});

test("changes the revision action when a targeted preview edit would change its dietary preference", async () => {
  const original = { ...preview(), dietaryPreference: "vegetarian" };
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(original)
    .mockResolvedValueOnce(original)
    .mockResolvedValueOnce({ ...preview("Vegan preview"), dietaryPreference: "vegan" });
  render(<NutritionPlans />);
  const preference = screen.getByRole("combobox", { name: "Dietary preference for this preview" });
  const select = (value) => fireEvent.change(preference, { target: { value } });

  select("vegetarian");
  buttonClick("Generate a plan");
  await screen.findByRole("heading", { name: "New plan" });
  fireEvent.click(screen.getByText("Choose days or meals (optional)"));
  fireEvent.click(within(screen.getByRole("group", { name: "Day 1", exact: true })).getByRole("checkbox", { name: "Whole day" }));
  requestChange("Change this day");
  buttonClick("Request changes");
  await screen.findByText("Choose days or meals (optional)");
  expect(request.mock.lastCall[1].body).toEqual({
    locale: "en", changeRequest: "Change this day", currentPreview: original, dayNumbers: [1],
  });

  fireEvent.click(screen.getByText("Choose days or meals (optional)"));
  fireEvent.click(within(screen.getByRole("group", { name: "Day 1", exact: true })).getByRole("checkbox", { name: "Whole day" }));
  requestChange("Use my new preference");
  select("vegan");
  const action = button("Update entire plan");
  expect(document.getElementById(action.getAttribute("aria-describedby")).textContent)
    .toContain("updating the entire plan");
  expect(request).toHaveBeenCalledTimes(3);
  fireEvent.click(action);
  await screen.findByRole("heading", { name: "Vegan preview" });
  expect(request.mock.lastCall[1].body).toEqual({
    locale: "en", changeRequest: "Use my new preference", currentPreview: original, dietaryPreference: "vegan",
  });
});

test("a failed save keeps the approval and request ID while activation remains a separate action", async () => {
  const pending = Promise.withResolvers();
  const activation = Promise.withResolvers();
  const onPlanActivated = vi.fn();
  const proposal = preview();
  const active = { ...saved, status: "active" };
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(proposal)
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce({ plan: saved })
    .mockResolvedValueOnce(page([saved]))
    .mockReturnValueOnce(activation.promise)
    .mockResolvedValueOnce({ plan: active })
    .mockResolvedValueOnce(page([active]));
  render(<NutritionPlans onPlanActivated={onPlanActivated} />);

  await screen.findByText("You have no saved plans yet.");
  buttonClick("Generate a plan");
  await screen.findByRole("heading", { name: "New plan" });
  expect(button("Save Plan").disabled).toBe(true);
  approve();
  await act(async () => {
    const save = button("Save Plan");
    fireEvent.click(save);
    fireEvent.click(save);
  });
  expect(request).toHaveBeenCalledTimes(3);
  expect(screen.getByText("Saving your plan…")).toBeTruthy();
  await act(async () => pending.reject(failure("NETWORK_ERROR")));
  expect((await screen.findByRole("alert")).textContent).toContain("save could not be confirmed");
  expect(box(/approve saving/i).checked).toBe(true);
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
  buttonClick("Save Plan");
  await screen.findByText("Plan saved. You can now activate it.");
  expect(request.mock.calls[2][1].body.clientRequestId).toEqual(expect.any(String));
  expect(request.mock.calls[2][1].body).toEqual(request.mock.calls[3][1].body);
  expect(request.mock.calls[3][1].body.plan).toEqual(proposal.plan);
  expect(request.mock.calls.some(([path]) => path === paths.activate)).toBe(false);

  const activate = await screen.findByRole("button", { name: "Activate Plan" });
  fireEvent.click(activate);
  expect(activate.disabled).toBe(true);
  await act(async () => activation.reject(failure("SERVER_ERROR", 500)));
  expect(screen.getByRole("alert").textContent).toContain("could not be activated");
  expect(activate.isConnected).toBe(true);
  expect(activate.disabled).toBe(false);
  expect(onPlanActivated).not.toHaveBeenCalled();

  fireEvent.click(activate);
  await screen.findByText("Plan activated. View your meals in the calendar.");
  expect(screen.getByRole("link", { name: "Calendar" }).getAttribute("href")).toBe("#calendar");
  expect(await screen.findByRole("button", { name: "Saved plan · Active" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
  expect(onPlanActivated).toHaveBeenCalledTimes(1);
});

test.each([["PLAN_NOT_SAVED", 409], ["NOT_FOUND", 404]])(
  "activation recovers from stale plan status %s",
  async (code, status) => {
    const request = vi.spyOn(apiClient, "request")
      .mockResolvedValueOnce(page([saved]))
      .mockResolvedValueOnce({ plan: { ...preview(saved.title).plan, ...saved } })
      .mockRejectedValueOnce(failure(code, status))
      .mockResolvedValueOnce(page([archived]));
    render(<NutritionPlans />);

    fireEvent.click(await screen.findByRole("button", { name: "Saved plan · Saved" }));
    await screen.findByRole("heading", { name: "Saved plan" });
    buttonClick("Activate Plan");
    expect((await screen.findByRole("alert")).textContent).toContain("no longer available for activation");
    expect(await screen.findByRole("button", { name: "Previous plan · Archived" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
    expect(request.mock.lastCall[0]).toBe(paths.history);
  },
);

test("an assistant plan change request revises the active plan as a reviewable preview", async () => {
  const active = { id: "32", title: "Active plan", status: "active" };
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([active, saved]))
    .mockResolvedValueOnce(preview("Budget plan"));
  render(<NutritionPlans planChangeRequest={{ id: "chat-1", changeRequest: "Make it budget friendly" }} />);
  expect(await screen.findByRole("heading", { name: "Budget plan" })).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith(paths.proposal, expect.objectContaining({
    method: "POST", body: { locale: "en", changeRequest: "Make it budget friendly", planId: "32" },
  }));
  expect(screen.getByText(/based on your assistant request/i)).toBeTruthy();
  expect(box(/approve saving/i).checked).toBe(false);
});

test("an assistant plan change request starts a new preview when no plan exists", async () => {
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(preview("Student plan"));
  render(<NutritionPlans planChangeRequest={{ id: "chat-2", changeRequest: "Cheap student meals" }} />);
  expect(await screen.findByRole("heading", { name: "Student plan" })).toBeTruthy();
  expect(request).toHaveBeenLastCalledWith(paths.proposal, expect.objectContaining({
    body: { locale: "en", changeRequest: "Cheap student meals" },
  }));
});

test("activation after a same-day check-in explains that the plan starts tomorrow", async () => {
  const tomorrow = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved]))
    .mockResolvedValueOnce({ plan: { ...saved, days: preview().plan.days } })
    .mockResolvedValueOnce({ plan: { ...saved, status: "active", activeFrom: tomorrow } })
    .mockResolvedValue(page([{ ...saved, status: "active" }]));
  render(<NutritionPlans />);
  fireEvent.click(await screen.findByRole("button", { name: "Saved plan · Saved" }));
  fireEvent.click(await screen.findByRole("button", { name: "Activate Plan" }));
  expect(await screen.findByText(/it starts tomorrow/)).toBeTruthy();
  expect(request).toHaveBeenCalledWith(paths.activate, expect.objectContaining({ method: "POST" }));
});

test("a saved plan can be deleted after confirmation", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved, archived]))
    .mockResolvedValueOnce({ id: saved.id })
    .mockResolvedValueOnce(page([archived]));
  const onPlanActivated = vi.fn();
  render(<NutritionPlans onPlanActivated={onPlanActivated} />);
  const remove = await screen.findByRole("button", { name: "Delete Saved plan" });
  fireEvent.click(remove);
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(remove);
  expect(await screen.findByText("Plan deleted.")).toBeTruthy();
  expect(request).toHaveBeenCalledWith("/plans/31", expect.objectContaining({ method: "DELETE" }));
  expect(confirm.mock.calls[1][0]).toContain("check-in history is also deleted");
  await screen.findByRole("button", { name: "Delete Previous plan" });
  expect(screen.queryByRole("button", { name: "Delete Saved plan" })).toBeNull();
  expect(onPlanActivated).toHaveBeenCalledTimes(1);
});

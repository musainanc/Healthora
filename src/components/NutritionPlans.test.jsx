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
const nameField = () => screen.getByRole("textbox", { name: "Plan name" });
function createPlan(title = "New plan") {
  fireEvent.change(nameField(), { target: { value: title } });
  buttonClick("Create plan");
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test("generation shows progress, handles timeouts and invalid responses, and renders a reviewed preview", async () => {
  const pending = Promise.withResolvers();
  const proposal = preview("Generated title");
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
  expect(screen.queryByRole("combobox")).toBeNull();
  createPlan();
  expect(screen.getByText("Preparing your preview…")).toBeTruthy();
  expect(button("Create plan").disabled).toBe(true);
  await act(async () => pending.reject(failure("AI_TIMEOUT", 504)));
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("timed out");
  expect(document.activeElement).toBe(alert);
  buttonClick("Create plan");
  expect((await screen.findByRole("alert")).textContent).toContain("could not be prepared");
  buttonClick("Create plan");

  // The user's name replaces the generated title.
  const heading = await screen.findByRole("heading", { name: "New plan" });
  expect(document.activeElement).toBe(heading);
  expect(screen.queryByText("Generated title")).toBeNull();
  expect(screen.getByText("Draft")).toBeTruthy();
  expect(button("Week 1").getAttribute("aria-pressed")).toBe("true");
  expect(button(/^Day 1/).getAttribute("aria-pressed")).toBe("true");
  const day = within(screen.getByRole("region", { name: "Day 1" }));
  expect(day.getByText("1,900 kcal")).toBeTruthy();
  expect(day.getByText("Serve warm")).toBeTruthy();
  expect(day.getByText("Portion · One bowl")).toBeTruthy();
  expect(day.getByText("0 g")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Reference" }).href).toBe("https://example.test/nutrition");
  expect(screen.queryByRole("link", { name: /Unsafe|Malformed/ })).toBeNull();
  expect(screen.queryByRole("textbox", { name: "What should change?" })).toBeNull();
  expect(screen.getByRole("link", { name: "Ask the AI Assistant" }).getAttribute("href")).toBe("#assistant");
  expect(button("Save Plan").disabled).toBe(true);
  expect(request.mock.calls.slice(1).map(([path, { body }]) => [path, body])).toEqual(
    Array.from({ length: 3 }, () => [paths.proposal, { locale: "en" }]),
  );
});

test("a plan needs a name and is saved under the name the user entered", async () => {
  const proposal = preview("Generated title");
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page())
    .mockResolvedValueOnce(proposal)
    .mockResolvedValueOnce({ plan: { ...saved, title: "Winter plan" } })
    .mockResolvedValueOnce(page([{ ...saved, title: "Winter plan" }]));
  render(<NutritionPlans />);
  await screen.findByText("You have no saved plans yet.");

  createPlan("   ");
  expect(screen.getByRole("alert").textContent).toBe("Enter a name for your plan.");
  expect(nameField().getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(nameField());
  expect(request).toHaveBeenCalledTimes(1);

  createPlan("  Winter plan  ");
  await screen.findByRole("heading", { name: "Winter plan" });
  approve();
  await act(async () => buttonClick("Save Plan"));
  await screen.findByText("Plan saved. You can now activate it.");
  expect(request.mock.calls[2][1].body.plan).toEqual({ ...proposal.plan, title: "Winter plan" });
});

test("a failed history page retries its cursor and an archived plan opens without activation", async () => {
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved], "31"))
    .mockResolvedValueOnce({ plans: null })
    .mockResolvedValueOnce(page([archived]))
    .mockResolvedValueOnce({ plan: { ...preview(archived.title).plan, ...archived } });
  render(<NutritionPlans />);

  fireEvent.click(await screen.findByRole("button", { name: "Load older plans" }));
  expect((await screen.findByRole("alert")).textContent).toContain("could not be loaded");
  expect(button("Open Saved plan")).toBeTruthy();
  buttonClick("Try again");
  fireEvent.click(await screen.findByRole("button", { name: "Open Previous plan" }));
  await screen.findByRole("heading", { name: "Previous plan" });
  expect(screen.getByText("Archived")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
  expect(request.mock.calls.map(([path]) => path)).toEqual([
    paths.history, "/plans?beforeId=31", "/plans?beforeId=31", "/plans/30",
  ]);

  // The day picker moves between weeks and days without new requests.
  buttonClick("Week 3");
  expect(button(/^Day 15/).getAttribute("aria-pressed")).toBe("true");
  buttonClick("Next day");
  expect(screen.getByRole("heading", { name: "Day 16" })).toBeTruthy();
  buttonClick("Plans");
  expect(await screen.findByRole("button", { name: "Open Previous plan" })).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(4);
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
  createPlan();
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
  expect(screen.getByText("Active")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
  buttonClick("Plans");
  expect(await screen.findByRole("heading", { name: "Saved plan" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "View plan" })).toBeTruthy();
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

    fireEvent.click(await screen.findByRole("button", { name: "Open Saved plan" }));
    await screen.findByRole("heading", { name: "Saved plan" });
    buttonClick("Activate Plan");
    expect((await screen.findByRole("alert")).textContent).toContain("no longer available for activation");
    expect(await screen.findByRole("button", { name: "Open Previous plan" })).toBeTruthy();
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
  fireEvent.click(await screen.findByRole("button", { name: "Open Saved plan" }));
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
  const actions = await screen.findByRole("button", { name: "More actions for Saved plan" });
  expect(screen.queryByRole("button", { name: "Delete Saved plan" })).toBeNull();
  fireEvent.click(actions);
  expect(actions.getAttribute("aria-expanded")).toBe("true");
  const remove = screen.getByRole("button", { name: "Delete Saved plan" });
  fireEvent.click(remove);
  // A cancelled confirmation leaves the menu open without deleting anything.
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Saved plan" }));
  expect(await screen.findByText("Plan deleted.")).toBeTruthy();
  expect(request).toHaveBeenCalledWith("/plans/31", expect.objectContaining({ method: "DELETE" }));
  expect(confirm.mock.calls[1][0]).toContain("check-in history is also deleted");
  await screen.findByRole("button", { name: "More actions for Previous plan" });
  expect(screen.queryByRole("button", { name: "More actions for Saved plan" })).toBeNull();
  expect(onPlanActivated).toHaveBeenCalledTimes(1);
});

test("a saved plan can be activated from the list, which then shows it as the active plan", async () => {
  const active = { ...saved, status: "active" };
  const onPlanActivated = vi.fn();
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved, archived]))
    .mockResolvedValueOnce({ plan: { ...active, activeFrom: "2000-01-01" } })
    .mockResolvedValueOnce(page([active, archived]));
  render(<NutritionPlans onPlanActivated={onPlanActivated} today={{ planId: "31", dayNumber: 4 }} />);
  expect(await screen.findByRole("heading", { name: "No active plan yet" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "More actions for Previous plan" }));
  expect(screen.queryByRole("button", { name: "Activate Plan" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "More actions for Saved plan" }));
  await act(async () => buttonClick("Activate Plan"));
  expect(request).toHaveBeenCalledWith(paths.activate, expect.objectContaining({ method: "POST" }));
  expect(await screen.findByText("Plan activated. View your meals in the calendar.")).toBeTruthy();
  expect(await screen.findByRole("heading", { name: "Saved plan" })).toBeTruthy();
  expect(screen.getByRole("progressbar", { name: "Day 4 of the current plan cycle" }).getAttribute("aria-valuenow")).toBe("4");
  expect(onPlanActivated).toHaveBeenCalledTimes(1);
});

test("an active plan can be renamed from the list without changing anything else", async () => {
  const active = { ...saved, status: "active" };
  const onPlanActivated = vi.fn();
  const pending = Promise.withResolvers();
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([active, archived]))
    .mockRejectedValueOnce(failure("INTERNAL_ERROR", 500))
    .mockReturnValueOnce(pending.promise);
  render(<NutritionPlans onPlanActivated={onPlanActivated} />);
  fireEvent.click(await screen.findByRole("button", { name: "More actions for Saved plan" }));
  fireEvent.click(screen.getByRole("button", { name: "Rename Saved plan" }));

  const dialog = screen.getByRole("dialog", { name: "Rename plan" });
  const field = within(dialog).getByRole("textbox", { name: "Plan name" });
  expect(field.value).toBe("Saved plan");
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "   " } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(within(dialog).getByRole("alert").textContent).toBe("Enter a name for your plan.");
  expect(request).toHaveBeenCalledTimes(1);

  // A failed request keeps the dialog and the typed name so the user can try again.
  fireEvent.change(field, { target: { value: "  Summer plan  " } });
  await act(async () => fireEvent.click(within(dialog).getByRole("button", { name: "Save" })));
  expect(within(dialog).getByRole("alert").textContent).toBe("The plan name could not be changed. Try again.");
  expect(field.value).toBe("  Summer plan  ");

  fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
  expect(request).toHaveBeenLastCalledWith("/plans/31",
    expect.objectContaining({ method: "PATCH", body: { title: "Summer plan" } }));
  expect(within(dialog).getByRole("button", { name: "Save" }).disabled).toBe(true);
  await act(async () => pending.resolve({ plan: { ...active, title: "Summer plan" } }));

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Plan name updated.")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "Summer plan" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "More actions for Summer plan" })).toBeTruthy();
  // The overview shows the active plan's name, so it refreshes.
  expect(onPlanActivated).toHaveBeenCalledTimes(1);
});

test("an open saved plan and an unsaved preview can be renamed from the plan heading", async () => {
  const detail = { ...saved, ...preview("Saved plan").plan };
  const request = vi.spyOn(apiClient, "request")
    .mockResolvedValueOnce(page([saved]))
    .mockResolvedValueOnce({ plan: detail })
    .mockResolvedValueOnce({ plan: { ...saved, title: "Weekday plan" } })
    .mockResolvedValueOnce(preview("Draft title"));
  const onPlanActivated = vi.fn();
  render(<NutritionPlans onPlanActivated={onPlanActivated} />);
  fireEvent.click(await screen.findByRole("button", { name: "Open Saved plan" }));
  fireEvent.click(await screen.findByRole("button", { name: "Rename Saved plan" }));
  const field = within(screen.getByRole("dialog")).getByRole("textbox", { name: "Plan name" });
  fireEvent.change(field, { target: { value: "Weekday plan" } });
  await act(async () => fireEvent.submit(field.form));
  expect(screen.getByRole("heading", { level: 2, name: "Weekday plan" })).toBeTruthy();
  expect(onPlanActivated).not.toHaveBeenCalled();

  // Escape closes the dialog without a request.
  fireEvent.click(screen.getByRole("button", { name: "Rename Weekday plan" }));
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();

  // A preview is renamed locally and saved later under its new name.
  buttonClick("Plans");
  createPlan("Draft title");
  await screen.findByRole("heading", { level: 2, name: "Draft title" });
  fireEvent.click(screen.getByRole("button", { name: "Rename Draft title" }));
  fireEvent.change(within(screen.getByRole("dialog")).getByRole("textbox", { name: "Plan name" }), { target: { value: "Better draft" } });
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
  expect(screen.getByRole("heading", { level: 2, name: "Better draft" })).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(4);
  approve();
  request.mockResolvedValueOnce({ plan: { id: "32", title: "Better draft", status: "saved" } }).mockResolvedValueOnce(page());
  await act(async () => buttonClick("Save Plan"));
  expect(request.mock.calls[4][1].body.plan.title).toBe("Better draft");
});

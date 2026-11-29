// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { emptyDashboard } from "../../../tests/fixtures/dashboard-response";
import { auth } from "../../services/firebase";
import i18n from "../../services/i18n";
import AccountSession from "./AccountSession";

vi.mock("../../services/firebase", () => ({ auth: { currentUser: null, authStateReady: async () => {} } }));

const userId = "9007199254740993";
const user = { uid: "synthetic-onboarding", displayName: "Onboarding Member", getIdToken: vi.fn(async () => "synthetic-token") };
let calls;
let profile;
let failNextProfileSave;

beforeEach(async () => {
  window.history.replaceState(null, "", "/");
  await i18n.changeLanguage("en");
  auth.currentUser = user;
  calls = [];
  profile = null;
  failNextProfileSave = false;
  let measurements = [];
  vi.stubGlobal("fetch", vi.fn(async (url, { method = "GET", body }) => {
    const call = `${method} ${url.pathname.replace("/api/v1", "")}`;
    const json = typeof body === "string" ? JSON.parse(body) : undefined;
    calls.push([call, json]);
    const currentWeightKg = measurements.at(-1)?.weightKg ?? null;
    switch (call) {
      case "POST /auth/bootstrap":
        return Response.json({ userId });
      case "GET /users/me":
        return Response.json({ user: { id: userId, firebaseUid: user.uid, displayName: user.displayName } });
      case "GET /profile":
        return Response.json({ profile, onboardingComplete: Boolean(profile), currentWeightKg });
      case "POST /weights": {
        const weight = { id: String(measurements.length + 1), userId, measuredAt: "2026-11-23T08:00:00Z", ...json };
        measurements = [...measurements, weight];
        return Response.json({ weight }, { status: 201 });
      }
      case "PUT /profile":
        if (failNextProfileSave) {
          failNextProfileSave = false;
          return Response.json({ error: { code: "INTERNAL_ERROR" } }, { status: 500 });
        }
        profile = { ...json, userId };
        return Response.json({ profile, onboardingComplete: true, currentWeightKg });
      case "GET /weights":
        return Response.json({ measurements, currentWeightKg });
      case "GET /dashboard":
        return Response.json(emptyDashboard(profile, "2026-11-23"));
      default:
        throw new Error(`Unexpected API call ${call}`);
    }
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test("sign-up steps 2 and 3 validate each answer and save the weight once before the profile and goal", async () => {
  render(<AccountSession user={user} onLogout={async () => {}} />);
  expect(await screen.findByRole("heading", { name: "Complete your health profile" })).toBeTruthy();
  expect(screen.getByText("Step 2 of 3")).toBeTruthy();
  expect(screen.queryByLabelText("Language")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
    "Enter your date of birth.",
    "Choose the sex to use for calorie calculations.",
    "Enter a height above 0 and up to 999.99 cm, with at most two decimal places.",
    "Enter a weight between 0.01 and 999.99 kg with at most two decimal places.",
    "Choose your activity level.",
  ]);
  expect(document.activeElement).toBe(screen.getByLabelText("Date of birth"));

  fireEvent.change(screen.getByLabelText("Date of birth"), { target: { value: "2000-02-29" } });
  fireEvent.click(screen.getByRole("radio", { name: "Female" }));
  fireEvent.change(screen.getByLabelText("Height (cm)"), { target: { value: "165" } });
  fireEvent.change(screen.getByLabelText("Weight (kg)"), { target: { value: "70,5" } });
  fireEvent.click(screen.getByRole("radio", { name: /Moderately active/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));

  const goalHeading = await screen.findByRole("heading", { name: "What is your goal?" });
  expect(document.activeElement).toBe(goalHeading);
  expect(calls.some(([call]) => call !== "GET /profile" && !call.startsWith("POST /auth") && call !== "GET /users/me")).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  expect(screen.getByRole("alert").textContent).toBe("Please select a weight goal.");

  fireEvent.click(screen.getByRole("radio", { name: /Lose weight/ }));
  const target = screen.getByLabelText("Target weight (kg)");
  fireEvent.change(target, { target: { value: "72" } });
  fireEvent.click(screen.getByRole("button", { name: "Get started" }));
  expect(screen.getByRole("alert").textContent).toBe("For weight loss, your target weight must be lower than your current weight.");

  fireEvent.change(target, { target: { value: "65" } });
  failNextProfileSave = true;
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Get started" })));
  expect((await screen.findByRole("alert")).textContent).toBe("Your health profile could not be saved. Please try again.");

  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Get started" })));
  expect(await screen.findByRole("heading", { name: "Hello, Onboarding Member" })).toBeTruthy();
  const writes = calls.filter(([call]) => !call.startsWith("GET") && !call.startsWith("POST /auth"));
  expect(writes).toEqual([
    ["POST /weights", { weightKg: 70.5 }],
    ["PUT /profile", expect.objectContaining({ heightCm: 165 })],
    ["PUT /profile", {
      birthDate: "2000-02-29", heightCm: 165, activityLevel: "moderately_active", sexForCalculation: "female",
      goalType: "weight_loss", targetWeightKg: 65, dietaryPreferences: undefined,
    }],
  ]);
});

test("the back button keeps step 2 answers and maintenance needs no target weight", async () => {
  profile = { userId, birthDate: "1990-05-01", heightCm: 180, activityLevel: null, sexForCalculation: "male" };
  render(<AccountSession user={user} onLogout={async () => {}} />);
  await screen.findByRole("heading", { name: "Complete your health profile" });
  expect(screen.getByLabelText("Date of birth").value).toBe("1990-05-01");
  expect(screen.getByRole("radio", { name: "Male" }).checked).toBe(true);
  fireEvent.change(screen.getByLabelText("Weight (kg)"), { target: { value: "80" } });
  fireEvent.click(screen.getByRole("radio", { name: /Sedentary/ }));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByRole("heading", { name: "What is your goal?" });
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText("Weight (kg)").value).toBe("80");
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  fireEvent.click(await screen.findByRole("radio", { name: /Maintain weight/ }));
  expect(screen.queryByLabelText("Target weight (kg)")).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Get started" })));
  await screen.findByRole("heading", { name: "Hello, Onboarding Member" });
  expect(calls.find(([call]) => call === "PUT /profile")[1]).toMatchObject({
    activityLevel: "sedentary", goalType: "maintenance", targetWeightKg: null,
  });
  expect(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("link", { name: "Overview" })
    .getAttribute("aria-current")).toBe("page");
});

test("loading shows a centered status with a way to sign out", async () => {
  const onLogout = vi.fn(async () => {});
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  render(<AccountSession user={user} onLogout={onLogout} />);
  expect(screen.getByRole("status").textContent).toBe("Loading your health profile…");
  expect(screen.queryByLabelText("Language")).toBeNull();
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Log Out" })));
  expect(onLogout).toHaveBeenCalledTimes(1);
});

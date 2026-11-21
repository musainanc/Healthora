// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  createUserWithEmailAndPassword,
  getAuth,
  onAuthStateChanged,
  updateProfile,
} from "firebase/auth";
import { createElement } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { bindTestAuth, createAccountApiFetch } from "./fixtures/account-session.js";

vi.mock("firebase/app", () => ({ initializeApp: vi.fn() }));
vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: vi.fn(),
  getAuth: vi.fn(),
  onAuthStateChanged: vi.fn(),
  updateProfile: vi.fn(),
}));

const auth = {};
let notifyAuthState;

beforeEach(async () => {
  vi.stubEnv("VITE_API_BASE_URL", "http://127.0.0.1:3000");
  vi.stubGlobal("fetch", createAccountApiFetch({ profileComplete: false }));
  for (const key of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "STORAGE_BUCKET", "MESSAGING_SENDER_ID", "APP_ID"]) {
    vi.stubEnv(`VITE_FIREBASE_${key}`, "synthetic-test-value");
  }
  getAuth.mockReturnValue(auth);
  onAuthStateChanged.mockImplementation((_auth, callback) => {
    notifyAuthState = bindTestAuth(auth, callback);
    return vi.fn();
  });

  const { default: i18n } = await import("../src/services/i18n.js");
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function renderApp(user) {
  const { default: App } = await import("../src/App.jsx");
  render(createElement(App));
  act(() => notifyAuthState(user));
}

test("FT-01 client: registers an account, saves its display name and opens health profile onboarding", async () => {
  const email = "registration@example.test";
  const password = "SyntheticPassword123";
  const account = { uid: "synthetic-new-account", email, displayName: null };
  createUserWithEmailAndPassword.mockImplementation(async () => {
    notifyAuthState(account);
    return { user: account };
  });
  updateProfile.mockImplementationOnce(async (user, fields) => Object.assign(user, fields));

  await renderApp(null);
  fireEvent.click(screen.getByRole("button", { name: "Create Account", exact: true }));
  fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "  Synthetic User  " } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: password } });
  fireEvent.change(screen.getByLabelText("Confirm Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Sign Up", exact: true }));

  expect(await screen.findByRole("heading", { name: "Complete your health profile" })).toBeTruthy();
  expect(screen.queryByRole("heading", { name: "Hello, Synthetic User" })).toBeNull();
  expect(createUserWithEmailAndPassword).toHaveBeenCalledExactlyOnceWith(auth, email, password);
  expect(updateProfile).toHaveBeenCalledExactlyOnceWith(account, { displayName: "Synthetic User" });
});

test("FT-01 client: an existing account can retry display-name onboarding after a save failure", async () => {
  const account = { uid: "synthetic-existing-account", displayName: null };
  updateProfile
    .mockRejectedValueOnce(new Error("synthetic profile update failure"))
    .mockImplementationOnce(async (user, fields) => Object.assign(user, fields));

  await renderApp(account);
  expect(screen.getByRole("heading", { name: "Set Your Display Name" })).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Display Name"), { target: { value: "Returning User" } });
  const save = screen.getByRole("button", { name: "Save Display Name" });
  fireEvent.click(save);

  expect((await screen.findByRole("alert")).textContent).toBe("Unable to save your display name. Please try again.");
  expect(screen.queryByRole("heading", { name: "Hello, Returning User" })).toBeNull();
  expect(save.disabled).toBe(false);
  fireEvent.click(save);

  expect(await screen.findByRole("heading", { name: "Complete your health profile" })).toBeTruthy();
  expect(updateProfile).toHaveBeenCalledTimes(2);
  expect(updateProfile).toHaveBeenLastCalledWith(account, { displayName: "Returning User" });
  expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
});

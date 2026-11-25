// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const stateKey = "healthoraViewSession";

beforeEach(() => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

test("a restored session keeps its identifier, while another account or a new sign-in gets a new one", async () => {
  const { endViewSession, viewSessionFor } = await import("./viewSession");
  const first = viewSessionFor("account-a");
  expect(viewSessionFor("account-a")).toBe(first);

  vi.resetModules();
  const reloaded = await import("./viewSession");
  expect(reloaded.viewSessionFor("account-a")).toBe(first);

  const other = reloaded.viewSessionFor("account-b");
  expect(other).not.toBe(first);
  reloaded.endViewSession();
  expect(reloaded.viewSessionFor("account-b")).not.toBe(other);
  endViewSession();
  expect(sessionStorage.getItem("healthora.viewSession")).toBeNull();
});

test("an unmarked deep link opens for the signed-in session and is marked as its own", async () => {
  const { claimViewEntry } = await import("./viewSession");
  window.history.replaceState({ scroll: 4 }, "", "/?source=bookmark#calendar");

  expect(claimViewEntry("session-a")).toBe("#calendar");
  expect(window.history.state).toEqual({ scroll: 4, [stateKey]: "session-a" });
  expect(window.location.search).toBe("?source=bookmark");
  expect(claimViewEntry("session-a")).toBe("#calendar");
});

test("an entry from an earlier session opens the overview and keeps the query string", async () => {
  const { claimViewEntry } = await import("./viewSession");
  window.history.replaceState({ [stateKey]: "session-a" }, "", "/?source=bookmark#calendar");

  expect(claimViewEntry("session-b")).toBe("");
  expect(window.location.hash).toBe("");
  expect(window.location.search).toBe("?source=bookmark");
  expect(window.history.state).toEqual({ [stateKey]: "session-b" });
});

test("in-app navigation marks new entries without taking over another session's entries", async () => {
  const { markViewEntry } = await import("./viewSession");
  window.history.replaceState(null, "", "/#nutrition-plans");
  markViewEntry("session-b");
  expect(window.history.state).toEqual({ [stateKey]: "session-b" });
  expect(window.location.hash).toBe("#nutrition-plans");

  window.history.replaceState({ [stateKey]: "session-a" }, "", "/#calendar");
  markViewEntry("session-b");
  expect(window.history.state).toEqual({ [stateKey]: "session-a" });
});

test("blocked session storage keeps the identifier for the current document", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("Storage blocked");
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage blocked");
  });
  vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
    throw new Error("Storage blocked");
  });
  const { endViewSession, viewSessionFor } = await import("./viewSession");
  const id = viewSessionFor("account-a");
  expect(viewSessionFor("account-a")).toBe(id);
  endViewSession();
  expect(viewSessionFor("account-a")).not.toBe(id);
});

// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError, apiClient } from "../services/apiClient.js";
import { useApiRequest } from "./useApiRequest.js";

const { auth, listeners } = vi.hoisted(() => ({
  auth: { currentUser: null },
  listeners: new Set(),
}));
vi.mock("../services/apiClient.js", async (importOriginal) => {
  const { ApiError: ClientError } = await importOriginal();
  return { ApiError: ClientError, apiClient: { request: vi.fn() } };
});
vi.mock("../services/firebase.js", () => ({
  auth,
  onAuthStateChanged: (_auth, listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
}));

function changeAuthUser(user) {
  auth.currentUser = user;
  for (const listener of listeners) listener(user);
}

afterEach(() => {
  cleanup();
  auth.currentUser = null;
  vi.resetAllMocks();
});

it("reports loading, exposes an error and retries a failed read on demand", async () => {
  const networkError = new ApiError("NETWORK_ERROR", "Connection unavailable", { retryable: true });
  let failRequest;
  apiClient.request
    .mockImplementationOnce(() => new Promise((resolve, reject) => { failRequest = reject; }))
    .mockResolvedValueOnce({ status: "ok" });
  const { result } = renderHook(useApiRequest);
  expect(result.current.status).toBe("idle");

  let attempt;
  act(() => { attempt = result.current.execute("/health", { requiresAuth: false }); });
  expect(result.current.status).toBe("loading");
  await act(async () => {
    failRequest(networkError);
    await attempt;
  });
  expect(result.current).toMatchObject({ status: "error", error: networkError, canRetry: true });
  expect(apiClient.request).toHaveBeenCalledOnce();

  await act(() => result.current.retry());
  expect(apiClient.request).toHaveBeenCalledTimes(2);
  expect(apiClient.request).toHaveBeenLastCalledWith("/health", {
    requiresAuth: false,
    signal: expect.any(AbortSignal),
  });
  expect(result.current).toMatchObject({ status: "success", data: { status: "ok" }, error: null, canRetry: false });
});

it("does not offer a generic retry for a rejected validation or a failed write", async () => {
  apiClient.request
    .mockRejectedValueOnce(new ApiError("VALIDATION_FAILED", "Invalid input", { status: 422 }))
    .mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "Connection unavailable", { retryable: true }));
  const { result } = renderHook(useApiRequest);

  await act(() => result.current.execute("/profile"));
  expect(result.current).toMatchObject({ status: "error", canRetry: false });
  await act(() => result.current.retry());
  expect(apiClient.request).toHaveBeenCalledOnce();

  await act(() => result.current.execute("/profile", { method: "POST", body: { heightCm: 180 } }));
  expect(result.current).toMatchObject({ status: "error", canRetry: false });
  await act(() => result.current.retry());
  expect(apiClient.request).toHaveBeenCalledTimes(2);
});

it("does not retry a previous user's request after switching accounts", async () => {
  auth.currentUser = { uid: "synthetic-first-user" };
  apiClient.request.mockRejectedValueOnce(new ApiError("NETWORK_ERROR", "Connection unavailable", { retryable: true }));
  const { result } = renderHook(useApiRequest);

  await act(() => result.current.execute("/profile"));
  expect(result.current.canRetry).toBe(true);

  auth.currentUser = { uid: "synthetic-second-user" };
  act(() => { result.current.retry(); });

  expect(apiClient.request).toHaveBeenCalledOnce();
  expect(result.current.canRetry).toBe(false);
});

it.each([
  ["signing out", null],
  ["switching accounts", { uid: "synthetic-second-user" }],
])("clears a completed protected response while the hook stays mounted after %s", async (_reason, nextUser) => {
  auth.currentUser = { uid: "synthetic-first-user" };
  apiClient.request.mockResolvedValueOnce({ name: "Synthetic first profile" });
  const { result } = renderHook(useApiRequest);

  await act(() => result.current.execute("/profile"));
  expect(result.current).toMatchObject({ status: "success", data: { name: "Synthetic first profile" } });

  act(() => changeAuthUser(nextUser));

  expect(result.current).toMatchObject({ status: "idle", data: null, error: null, canRetry: false });
});

it("cancels pending protected work and discards its late response when the account changes", async () => {
  auth.currentUser = { uid: "synthetic-first-user" };
  let finishRequest;
  apiClient.request.mockImplementationOnce(() => new Promise((resolve) => { finishRequest = resolve; }));
  const { result } = renderHook(useApiRequest);

  let pending;
  act(() => { pending = result.current.execute("/profile"); });
  const signal = apiClient.request.mock.calls[0][1].signal;
  act(() => changeAuthUser({ uid: "synthetic-second-user" }));

  expect(signal.aborted).toBe(true);
  await act(async () => {
    finishRequest({ name: "Synthetic first profile" });
    await pending;
  });
  expect(result.current).toMatchObject({ status: "idle", data: null });
});

it("allows a protected request to finish after the initial session is restored", async () => {
  let finishRequest;
  apiClient.request.mockImplementationOnce(() => new Promise((resolve) => { finishRequest = resolve; }));
  const { result } = renderHook(useApiRequest);

  let pending;
  act(() => { pending = result.current.execute("/profile"); });
  const signal = apiClient.request.mock.calls[0][1].signal;
  act(() => changeAuthUser({ uid: "synthetic-restored-user" }));

  expect(signal.aborted).toBe(false);
  await act(async () => {
    finishRequest({ name: "Synthetic restored profile" });
    await pending;
  });
  expect(result.current).toMatchObject({ status: "success", data: { name: "Synthetic restored profile" } });
});

it("keeps a public response across an account change", async () => {
  auth.currentUser = { uid: "synthetic-first-user" };
  apiClient.request.mockResolvedValueOnce({ status: "ok" });
  const { result } = renderHook(useApiRequest);

  await act(() => result.current.execute("/health", { requiresAuth: false }));
  act(() => changeAuthUser({ uid: "synthetic-second-user" }));

  expect(result.current).toMatchObject({ status: "success", data: { status: "ok" } });
});

it("cancels superseded work and ignores its late result", async () => {
  let finishFirst;
  apiClient.request
    .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockResolvedValueOnce({ value: "new request" });
  const { result } = renderHook(useApiRequest);

  let first;
  act(() => { first = result.current.execute("/first"); });
  const firstSignal = apiClient.request.mock.calls[0][1].signal;
  await act(() => result.current.execute("/second"));

  expect(firstSignal.aborted).toBe(true);
  await act(async () => {
    finishFirst({ value: "stale request" });
    await first;
  });
  expect(result.current).toMatchObject({ status: "success", data: { value: "new request" } });
});

it("cancels the active request on unmount", async () => {
  apiClient.request.mockImplementationOnce((_path, { signal }) => new Promise((resolve) => {
    signal.addEventListener("abort", resolve, { once: true });
  }));
  const { result, unmount } = renderHook(useApiRequest);

  let request;
  act(() => { request = result.current.execute("/health"); });
  const signal = apiClient.request.mock.calls[0][1].signal;
  unmount();
  await request;

  expect(signal.aborted).toBe(true);
});

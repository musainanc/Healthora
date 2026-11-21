import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../tests/fixtures/api-contract.json";
import { ApiError, apiClient } from "./apiClient.js";

const { auth } = vi.hoisted(() => ({
  auth: { authStateReady: vi.fn(), currentUser: null },
}));
vi.mock("./firebase.js", () => ({ auth }));

const initialToken = "SYNTHETIC_INITIAL_TOKEN";
const refreshedToken = "SYNTHETIC_REFRESHED_TOKEN";
const fetchMock = vi.fn();
let user;

function jsonResponse(status, body) {
  return Response.json(body, { status });
}

function rejected(status, code, message = "Synthetic server message") {
  return jsonResponse(status, { error: { code, message, details: null } });
}

beforeEach(() => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/api/v1/");
  vi.stubGlobal("fetch", fetchMock);
  auth.authStateReady.mockResolvedValue(undefined);
  user = { getIdToken: vi.fn().mockResolvedValue(initialToken) };
  auth.currentUser = user;
});

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("the shared frontend API client", () => {
  it("sends the current Firebase token and preserves JSON identifiers and dates", async () => {
    const measurement = contract.weightMeasurement.json;
    fetchMock.mockResolvedValueOnce(jsonResponse(201, measurement));

    const result = await apiClient.request(`/api/v1/weights?userId=${measurement.userId}`, {
      method: "POST",
      body: measurement,
    });

    const [url, options] = fetchMock.mock.calls[0];
    expect(url.href).toBe(`https://api.example.test/api/v1/weights?userId=${measurement.userId}`);
    expect(options).toMatchObject({
      method: "POST",
      headers: { Accept: "application/json", Authorization: `Bearer ${initialToken}`, "Content-Type": "application/json" },
      credentials: "omit",
      redirect: "error",
    });
    expect(JSON.parse(options.body)).toEqual(measurement);
    expect(result).toEqual(measurement);
    expect(typeof result.id).toBe("string");
    expect(auth.authStateReady).toHaveBeenCalledOnce();
    expect(user.getIdToken).toHaveBeenCalledWith(false);
  });

  it("allows public operational requests without reading or sending a Firebase token", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
    const health = contract.responses.health;
    fetchMock.mockResolvedValueOnce(jsonResponse(health.status, health.body));

    await expect(apiClient.request("/health", { requiresAuth: false })).resolves.toEqual(health.body);

    const [url, options] = fetchMock.mock.calls[0];
    expect(url.href).toBe("https://api.example.test/api/v1/health");
    expect(options.headers).not.toHaveProperty("Authorization");
    expect(auth.authStateReady).not.toHaveBeenCalled();
    expect(user.getIdToken).not.toHaveBeenCalled();
  });

  it("uses the loopback backend by default in development and requires a production address", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    await apiClient.request("/health", { requiresAuth: false });
    expect(fetchMock.mock.calls[0][0].href).toBe("http://127.0.0.1:3000/api/v1/health");

    vi.stubEnv("DEV", false);
    await expect(apiClient.request("/health", { requiresAuth: false })).rejects.toMatchObject({
      code: "INVALID_API_BASE_URL",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("waits for Firebase session restoration before reading the current user", async () => {
    auth.currentUser = null;
    auth.authStateReady.mockImplementationOnce(async () => {
      await Promise.resolve();
      auth.currentUser = user;
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));

    await apiClient.request("/users/me");

    expect(user.getIdToken).toHaveBeenCalledWith(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not send a protected request if the signed-in account changes while auth becomes ready", async () => {
    let finishAuth;
    auth.authStateReady.mockImplementationOnce(() => new Promise((resolve) => { finishAuth = resolve; }));
    const replacement = { getIdToken: vi.fn().mockResolvedValue("SYNTHETIC_REPLACEMENT_TOKEN") };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));

    const request = apiClient.request("/users/me");
    auth.currentUser = replacement;
    finishAuth();

    await expect(request).rejects.toMatchObject({ code: "AUTH_SESSION_CHANGED", status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(user.getIdToken).not.toHaveBeenCalled();
    expect(replacement.getIdToken).not.toHaveBeenCalled();
  });

  it("rejects a protected request with no session before starting a network request", async () => {
    auth.currentUser = null;

    await expect(apiClient.request("/users/me")).rejects.toMatchObject({
      code: "AUTH_REQUIRED",
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forces one Firebase refresh on 401 and replays the same serialized request", async () => {
    user.getIdToken.mockResolvedValueOnce(initialToken).mockResolvedValueOnce(refreshedToken);
    fetchMock
      .mockResolvedValueOnce(rejected(401, "TOKEN_EXPIRED"))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(apiClient.request("/profile", { method: "PUT", body: { heightCm: 180 } })).resolves.toBeNull();

    expect(user.getIdToken.mock.calls).toEqual([[false], [true]]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const options = fetchMock.mock.calls.map(([, init]) => init);
    expect(options.map((init) => init.headers.Authorization)).toEqual([`Bearer ${initialToken}`, `Bearer ${refreshedToken}`]);
    expect(options.map((init) => init.body)).toEqual(['{"heightCm":180}', '{"heightCm":180}']);
  });

  it("stops after one refresh and exposes only a sanitized error on a second 401", async () => {
    user.getIdToken.mockResolvedValueOnce(initialToken).mockResolvedValueOnce(refreshedToken);
    fetchMock
      .mockResolvedValueOnce(rejected(401, "TOKEN_EXPIRED"))
      .mockResolvedValueOnce(rejected(401, refreshedToken, `Tokens: ${initialToken} ${refreshedToken}`));
    const consoleCalls = ["log", "error", "warn"].map((method) => vi.spyOn(console, method));

    const error = await apiClient.request("/users/me").catch((failure) => failure);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 401, code: "UNAUTHORIZED", retryable: false });
    for (const token of [initialToken, refreshedToken]) {
      expect(String(error)).not.toContain(token);
      expect(JSON.stringify(error)).not.toContain(token);
    }
    expect(error.cause).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const spy of consoleCalls) expect(spy).not.toHaveBeenCalled();
  });

  it("skips refresh when the active Firebase user changes during a request", async () => {
    fetchMock.mockImplementationOnce(async () => {
      auth.currentUser = { getIdToken: vi.fn().mockResolvedValue("SYNTHETIC_DIFFERENT_USER") };
      return rejected(401, "TOKEN_EXPIRED");
    });

    await expect(apiClient.request("/users/me")).rejects.toMatchObject({ code: "AUTH_SESSION_CHANGED" });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(user.getIdToken.mock.calls).toEqual([[false]]);
    expect(auth.currentUser.getIdToken).not.toHaveBeenCalled();
  });

  it.each([
    [404, "NOT_FOUND", false],
    [409, "PLAN_CONFLICT", false],
    [422, "VALIDATION_FAILED", false],
    [503, "DATABASE_UNAVAILABLE", true],
  ])("maps HTTP %s and preserves a safe backend error code", async (status, code, retryable) => {
    fetchMock.mockResolvedValueOnce(rejected(status, code, `Internal diagnostic: ${initialToken}`));

    const error = await apiClient.request("/plans").catch((failure) => failure);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status, code, retryable });
    expect(error.message).not.toContain(initialToken);
    expect(user.getIdToken.mock.calls).toEqual([[false]]);
  });

  it("handles a non-JSON gateway failure and a malformed successful response", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Gateway failure", { status: 502 }))
      .mockResolvedValueOnce(new Response("Invalid success response", { status: 200 }));

    await expect(apiClient.request("/plans")).rejects.toMatchObject({ status: 502, code: "SERVER_ERROR", retryable: true });
    await expect(apiClient.request("/plans")).rejects.toMatchObject({ status: 200, code: "INVALID_API_RESPONSE" });
  });

  it("returns a retryable network error without exposing the underlying exception", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError(`Sensitive fetch error: ${initialToken}`));

    const error = await apiClient.request("/plans").catch((failure) => failure);

    expect(error).toMatchObject({ status: null, code: "NETWORK_ERROR", retryable: true });
    expect(error.message).not.toContain(initialToken);
    expect(error.cause).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns a sanitized error when Firebase cannot retrieve a token", async () => {
    user.getIdToken.mockRejectedValueOnce(new Error(`Provider diagnostic: ${initialToken}`));

    const error = await apiClient.request("/plans").catch((failure) => failure);
    expect(error).toMatchObject({ code: "AUTH_UNAVAILABLE", retryable: true });
    expect(error.message).not.toContain(initialToken);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["https://outside.example.test/health", "//outside.example.test/health", "/api/v1/%2e%2e/health"])(
    "rejects an endpoint outside the configured API: %s", async (path) => {
      await expect(apiClient.request(path)).rejects.toMatchObject({ code: "INVALID_API_PATH" });
      expect(user.getIdToken).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("rejects cleartext remote backends before accessing Firebase", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://api.example.test/api/v1");

    await expect(apiClient.request("/users/me")).rejects.toMatchObject({ code: "INVALID_API_BASE_URL" });
    expect(user.getIdToken).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects invalid methods and read bodies without making a request", async () => {
    await expect(apiClient.request("/profile", { method: "CONNECT" })).rejects.toMatchObject({
      code: "INVALID_REQUEST_METHOD",
    });
    await expect(apiClient.request("/profile", { body: { heightCm: 180 } })).rejects.toMatchObject({
      code: "INVALID_REQUEST_METHOD",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets fetch set the multipart boundary and cancels without a network request when already aborted", async () => {
    const body = new FormData();
    body.append("sample", "synthetic value");
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    const controller = new AbortController();

    await apiClient.request("/example-upload", { method: "POST", body, signal: controller.signal });
    expect(fetchMock.mock.calls[0][1].body).toBe(body);
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty("Content-Type");

    controller.abort();
    await expect(apiClient.request("/health", { requiresAuth: false, signal: controller.signal })).rejects.toMatchObject({
      code: "REQUEST_CANCELLED",
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

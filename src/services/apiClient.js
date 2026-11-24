import { auth } from "./firebase.js";

const apiPrefix = "/api/v1";
const localApiOrigin = "http://127.0.0.1:3000";
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

const httpErrors = {
  400: ["BAD_REQUEST", "The API could not process this request."],
  401: ["UNAUTHORIZED", "Your session could not be verified. Please sign in again."],
  404: ["NOT_FOUND", "The requested resource is unavailable."],
  409: ["CONFLICT", "The request conflicts with the current state."],
  413: ["CONTENT_TOO_LARGE", "The request is too large."],
  415: ["UNSUPPORTED_MEDIA_TYPE", "The request format is unsupported."],
  422: ["VALIDATION_FAILED", "Some of the submitted information is invalid."],
  429: ["TOO_MANY_REQUESTS", "Too many requests. Please try again later."],
};

export class ApiError extends Error {
  constructor(code, message, { status = null, retryable = false } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

function getApiOrigin() {
  const configuredUrl = import.meta.env.VITE_API_BASE_URL?.trim() || (import.meta.env.DEV ? localApiOrigin : "");
  const invalidConfig = () => new ApiError("INVALID_API_BASE_URL", "The API address is missing or invalid.");
  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw invalidConfig();
  }

  const allowedProtocol = url.protocol === "https:" ||
    (url.protocol === "http:" && loopbackHosts.has(url.hostname));
  if (!allowedProtocol || url.username || url.password || url.search || url.hash ||
      !["/", apiPrefix, `${apiPrefix}/`].includes(url.pathname)) {
    throw invalidConfig();
  }
  return url.origin;
}

function makeEndpoint(path) {
  const invalidPath = () => new ApiError("INVALID_API_PATH", "The API endpoint must be a path within /api/v1.");
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || /[\\#\s]/.test(path)) {
    throw invalidPath();
  }
  const alreadyPrefixed = path.startsWith(`${apiPrefix}/`);
  const origin = getApiOrigin();
  const url = new URL(alreadyPrefixed ? path : `${apiPrefix}${path}`, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${apiPrefix}/`)) {
    throw invalidPath();
  }
  return url;
}

function checkSession(user, signal) {
  if (signal?.aborted) {
    throw new ApiError("REQUEST_CANCELLED", "The request was cancelled.");
  }
  if (user && auth?.currentUser !== user) {
    throw new ApiError("AUTH_SESSION_CHANGED", "Your sign-in session changed.", { status: 401 });
  }
}

async function getUser(signal) {
  const startingUser = auth?.currentUser;
  try {
    await auth?.authStateReady();
  } catch {
    checkSession(startingUser, signal);
    throw new ApiError("AUTH_UNAVAILABLE", "Your sign-in session could not be loaded.", { retryable: true });
  }
  checkSession(startingUser, signal);
  const user = startingUser ?? auth?.currentUser;
  if (!user) {
    throw new ApiError("AUTH_REQUIRED", "Please sign in to continue.", { status: 401 });
  }
  return user;
}

async function getToken(user, refresh, signal) {
  checkSession(user, signal);
  let token;
  try {
    token = await user.getIdToken(refresh);
  } catch {
    // Use a client-owned error instead of Firebase diagnostics.
  }
  checkSession(user, signal);
  if (typeof token !== "string" || !token) {
    throw new ApiError("AUTH_UNAVAILABLE", "Your sign-in session could not be verified.", { retryable: true });
  }
  return token;
}

function encodeBody(body) {
  if (body === undefined || body instanceof FormData) return { body };
  try {
    const json = JSON.stringify(body);
    if (json !== undefined) return { body: json, contentType: "application/json" };
  } catch {
    // Serialization errors can contain values from the original input.
  }
  throw new ApiError("INVALID_REQUEST_BODY", "The request body could not be encoded.");
}

async function send(url, method, payload, token, user, signal) {
  checkSession(user, signal);
  const headers = { Accept: "application/json" };
  if (payload.contentType) headers["Content-Type"] = payload.contentType;
  if (payload.language) headers["Accept-Language"] = payload.language;
  if (token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(url, {
      method, headers, body: payload.body, signal, credentials: "omit", redirect: "error",
    });
  } catch {
    checkSession(user, signal);
    throw new ApiError("NETWORK_ERROR", "The API could not be reached.", { retryable: true });
  }
  checkSession(user, signal);
  return response;
}

async function readResponse(response, method, tokens, user, signal) {
  const status = response.status;
  if (response.ok && (method === "HEAD" || status === 204 || status === 205)) return null;

  let data;
  try {
    data = await response.json();
  } catch {
    checkSession(user, signal);
    if (response.ok) {
      throw new ApiError("INVALID_API_RESPONSE", "The API returned an invalid response.", { status });
    }
  }
  checkSession(user, signal);
  if (response.ok) return data;

  const retryable = status === 429 || status >= 500;
  const [fallbackCode, message] = httpErrors[status] ?? (retryable
    ? ["SERVER_ERROR", "The API could not complete the request."]
    : ["REQUEST_FAILED", "The API rejected the request."]);
  const code = data?.error?.code;
  const safeCode = typeof code === "string" && /^[A-Z][A-Z0-9_]{1,63}$/.test(code) &&
    !tokens.some((token) => code.includes(token));
  throw new ApiError(safeCode ? code : fallbackCode, message, { status, retryable });
}

async function request(path, { method = "GET", body, requiresAuth = true, signal, language } = {}) {
  const url = makeEndpoint(path);
  const verb = typeof method === "string" ? method.toUpperCase() : "";
  if (!/^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(verb) ||
      (body !== undefined && (verb === "GET" || verb === "HEAD"))) {
    throw new ApiError("INVALID_REQUEST_METHOD", "The request method or body is invalid.");
  }
  const payload = encodeBody(body);
  // Only the supported app languages are sent, so the header cannot carry arbitrary input.
  if (language === "en" || language === "tr") payload.language = language;
  checkSession(null, signal);
  const user = requiresAuth === false ? null : await getUser(signal);
  const tokens = user ? [await getToken(user, false, signal)] : [];
  let response = await send(url, verb, payload, tokens[0], user, signal);
  if (user && response.status === 401) {
    await response.body?.cancel().catch(() => {});
    const refreshedToken = await getToken(user, true, signal);
    tokens.push(refreshedToken);
    response = await send(url, verb, payload, refreshedToken, user, signal);
  }
  return readResponse(response, verb, tokens, user, signal);
}

export const apiClient = { request };

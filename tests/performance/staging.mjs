import { resolveTarget } from "./config.js";
import { runBaseline } from "./run.mjs";

async function getFixtureToken({ apiKey, email, password, uid }) {
  const endpoint = new URL("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword");
  endpoint.searchParams.set("key", apiKey);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Staging Firebase fixture sign-in failed.");
  const { localId, idToken } = await response.json();
  if (localId !== uid || typeof idToken !== "string" || !idToken) {
    throw new Error("Staging Firebase returned an unexpected fixture identity.");
  }
  return idToken;
}

async function main() {
  const origin = resolveTarget("staging", process.env.PERF_BASE_URL);
  if (!/^[0-9a-f]{40}$/.test(process.env.PERF_DEPLOYED_REVISION ?? "")) {
    throw new Error("Set the full commit SHA of the verified staging deployment.");
  }
  const { PERF_FIREBASE_API_KEY: apiKey, PERF_FIXTURE_EMAIL: email,
    PERF_FIXTURE_PASSWORD: password, PERF_FIXTURE_UID: uid } = process.env;
  if (!apiKey || !email || !password || !uid) throw new Error("Set the staging Firebase fixture settings.");
  await runBaseline({ mode: "staging", origin, getToken: () => getFixtureToken({ apiKey, email, password, uid }) });
}

main().catch(() => {
  // Fetch and JSON parser error objects can contain values from the auth request.
  console.error("Staging baseline failed. Check the approved URL, deployed revision, fixture settings and k6 results above.");
  process.exitCode = 1;
});

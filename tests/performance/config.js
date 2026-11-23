export const stagingOrigin = "https://healthora-backend-staging-staging.up.railway.app";
export const fixtureTitle = "Healthora performance fixture";

export const p95Ms = {
  health: 700,
  dashboard: 900,
  calendar: 800,
  progress: 600,
};

export function resolveTarget(mode, origin) {
  if (mode === "staging" && origin === stagingOrigin) return origin;
  if (mode === "local" && typeof origin === "string") {
    const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(origin);
    if (match?.[0] === origin && Number(match[1]) <= 65535) return origin;
  }
  throw new Error("Use the approved Railway staging HTTPS origin or an explicit local IPv4 loopback origin.");
}

export function workload(smoke) {
  return smoke ? { vus: 1, iterations: 1 } : { vus: 5, duration: "30s" };
}

export function thresholds(endpoints) {
  return Object.fromEntries(endpoints.flatMap((name) => [
    [`http_req_duration{endpoint:${name}}`, [`p(95)<${p95Ms[name]}`]],
    [`http_req_failed{endpoint:${name}}`, ["rate<0.01"]],
    [`checks{endpoint:${name}}`, ["rate==1"]],
    [`http_reqs{endpoint:${name}}`, ["count>0"]],
  ]));
}

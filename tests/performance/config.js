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

// The ramp is a short stress profile: it raises concurrency to ten times the baseline and holds
// it, with the same thresholds, to show where latency starts to grow.
export const rampStages = [
  { duration: "30s", target: 10 },
  { duration: "30s", target: 25 },
  { duration: "30s", target: 50 },
  { duration: "30s", target: 50 },
  { duration: "10s", target: 0 },
];

export function workload(smoke, profile = "baseline") {
  if (smoke) return { vus: 1, iterations: 1 };
  if (profile === "ramp") return { stages: rampStages };
  if (profile === "baseline") return { vus: 5, duration: "30s" };
  throw new Error("Use the baseline or ramp performance profile.");
}

// The ramp multiplies the request rate, so it runs only against the local loopback stack.
export function resolveProfile(mode, profile) {
  const value = profile || "baseline";
  if (value === "baseline" || (value === "ramp" && mode === "local")) return value;
  throw new Error("The ramp profile runs only in local mode; staging runs the paced baseline.");
}

export function thresholds(endpoints) {
  return Object.fromEntries(endpoints.flatMap((name) => [
    [`http_req_duration{endpoint:${name}}`, [`p(95)<${p95Ms[name]}`]],
    [`http_req_failed{endpoint:${name}}`, ["rate<0.01"]],
    [`checks{endpoint:${name}}`, ["rate==1"]],
    [`http_reqs{endpoint:${name}}`, ["count>0"]],
  ]));
}

import assert from "node:assert/strict";
import test from "node:test";
import { resolveTarget, stagingOrigin, thresholds, workload } from "./config.js";

test("only the canonical Railway staging origin can be targeted in staging", () => {
  assert.equal(resolveTarget("staging", stagingOrigin), stagingOrigin);
  for (const target of [
    undefined, "https://healthora.example", "http://127.0.0.1:3000",
    stagingOrigin + ".example", stagingOrigin + ":443", stagingOrigin + "/api/v1",
    stagingOrigin.replace("https://", "http://"),
    stagingOrigin.replace("https://", "https://example.com@"),
  ]) {
    assert.throws(() => resolveTarget("staging", target), /approved Railway staging/);
  }
});

test("local mode requires an explicit IPv4 loopback origin", () => {
  assert.equal(resolveTarget("local", "http://127.0.0.1:65535"), "http://127.0.0.1:65535");
  for (const target of [
    stagingOrigin, "http://127.0.0.1:0", "http://127.0.0.1:65536", "http://127.0.0.1:3000/",
    "https://127.0.0.1:3000", "http://127.0.0.2:3000", "http://127.0.0.1.example:3000",
    "http://127.0.0.1:3000\n",
  ]) {
    assert.throws(() => resolveTarget("local", target), /IPv4 loopback/);
  }
  assert.throws(() => resolveTarget(undefined, stagingOrigin));
});

test("the baseline bounds total concurrency and gates every measured endpoint", () => {
  assert.deepEqual(workload(false), { vus: 5, duration: "30s" });
  assert.deepEqual(workload(true), { vus: 1, iterations: 1 });
  const expected = { health: 700, dashboard: 900, calendar: 800, progress: 600 };
  const metrics = thresholds(Object.keys(expected));
  for (const [name, p95] of Object.entries(expected)) {
    assert.deepEqual(metrics[`http_req_duration{endpoint:${name}}`], [`p(95)<${p95}`]);
    assert.deepEqual(metrics[`http_req_failed{endpoint:${name}}`], ["rate<0.01"]);
    assert.deepEqual(metrics[`checks{endpoint:${name}}`], ["rate==1"]);
    assert.deepEqual(metrics[`http_reqs{endpoint:${name}}`], ["count>0"]);
  }
});

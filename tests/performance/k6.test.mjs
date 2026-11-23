import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runBaseline } from "./run.mjs";

test("a non-200 health response fails k6 and prevents authenticated requests", async () => {
  const directory = await mkdtemp(join(tmpdir(), "healthora-perf-threshold-"));
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(503, { "Content-Type": "application/json" });
    response.end('{"status":"unavailable"}');
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    process.env.PERF_SMOKE = "1";
    process.env.PERF_OUTPUT_DIR = directory;
    await assert.rejects(runBaseline({
      mode: "local", origin: `http://127.0.0.1:${server.address().port}`,
      getToken: () => assert.fail("Health failed before token acquisition"),
    }), /k6 health exited with 99/);
    assert.deepEqual(requests, ["/api/v1/health"]);
    assert.ok(existsSync(join(directory, "health.csv")));
    assert.ok(existsSync(join(directory, "health.json")));
    assert.ok(!existsSync(join(directory, "api.csv")));
  } finally {
    delete process.env.PERF_SMOKE;
    delete process.env.PERF_OUTPUT_DIR;
    if (server.listening) await new Promise((done) => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

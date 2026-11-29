import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { istanbulCalendarDate } from "../../backend/src/calendar-date.js";
import { resolveProfile, resolveTarget } from "./config.js";

async function runK6(script, prefix, directory, env) {
  const file = fileURLToPath(new URL(script, import.meta.url));
  await new Promise((done, reject) => {
    const child = spawn(process.env.PERF_K6_BIN || "k6", [
      "run", "--out", `csv=${join(directory, prefix + ".csv")}`,
      "--summary-export", join(directory, prefix + ".json"), file,
    ], { env, stdio: "inherit" });
    child.once("error", () => reject(new Error("Could not start k6. Install k6 or set PERF_K6_BIN.")));
    child.once("exit", (code, signal) => {
      if (code === 0) done();
      else reject(new Error(`k6 ${prefix} exited with ${code ?? signal}.`));
    });
  });
}

export async function runBaseline({ mode, origin, getToken }) {
  const baseUrl = resolveTarget(mode, origin);
  const smoke = process.env.PERF_SMOKE === "1";
  const profile = resolveProfile(mode, process.env.PERF_PROFILE);
  const directory = process.env.PERF_OUTPUT_DIR
    ? resolve(process.env.PERF_OUTPUT_DIR)
    : await mkdtemp(join(tmpdir(), "healthora-perf-"));
  await mkdir(directory, { recursive: true });
  const startedAt = new Date();
  const today = istanbulCalendarDate(startedAt);
  await writeFile(join(directory, "run.json"), JSON.stringify({
    testRevision: process.env.GITHUB_SHA ?? null,
    deployedRevision: mode === "staging" ? process.env.PERF_DEPLOYED_REVISION : null,
    origin: baseUrl, mode, smoke, profile,
    startedAt: startedAt.toISOString(), calendarEnd: today,
  }, null, 2) + "\n");
  console.info("Performance report directory: " + directory);
  // Limit the subprocess environment to the test settings. In particular, k6
  // option overrides and proxy environment variables are outside the runner.
  const env = {
    PATH: process.env.PATH,
    PERF_MODE: mode,
    PERF_BASE_URL: baseUrl,
    PERF_SMOKE: smoke ? "1" : "0",
    PERF_PROFILE: profile,
    PERF_TODAY: today,
  };
  await runK6("health-smoke.js", "health", directory, env);
  const token = await getToken();
  await runK6("api-baseline.js", "api", directory, { ...env, PERF_TOKEN: token });
}

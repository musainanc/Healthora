import { defineConfig, devices } from "@playwright/test";
import { backendOrigin, frontendOrigin, frontendPort } from "./tests/e2e/support/endpoints.js";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "node_modules/.cache/healthora-e2e/results",
  forbidOnly: Boolean(process.env.CI),
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  use: {
    baseURL: frontendOrigin,
    locale: "en-US",
    serviceWorkers: "block",
    screenshot: "only-on-failure",
    trace: { mode: "retain-on-failure", sources: false },
  },
  webServer: [
    { command: "node tests/e2e/support/server.js", url: backendOrigin + "/api/v1/ready" },
    {
      command: "npm run dev -- --config tests/e2e/vite.config.js --host 127.0.0.1 --port " + frontendPort + " --strictPort",
      url: frontendOrigin,
    },
  ],
});

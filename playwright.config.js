import { defineConfig, devices } from "@playwright/test";
import { backendOrigin, frontendOrigin, frontendPort } from "./tests/e2e/support/endpoints.js";

// The suite runs the production build behind `vite preview`, the server Railway staging uses, so
// every flow runs under the production Content-Security-Policy and security headers.
// E2E_DEV_SERVER=1 switches to the Vite dev server for debugging; it has no security headers.
const e2eConfig = "--config tests/e2e/vite.config.js";
const e2eOutDir = "--outDir node_modules/.cache/healthora-e2e/dist";
const listen = `--host 127.0.0.1 --port ${frontendPort} --strictPort`;
const frontendCommand = process.env.E2E_DEV_SERVER === "1"
  ? `npm run dev -- ${e2eConfig} ${listen}`
  : `npm run build -- ${e2eConfig} ${e2eOutDir} --emptyOutDir && npm run preview -- ${e2eConfig} ${e2eOutDir} ${listen}`;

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
    { command: frontendCommand, url: frontendOrigin, timeout: 180_000 },
  ],
});

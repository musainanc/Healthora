import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  testDir: ".",
  outputDir: "../../node_modules/.cache/playwright-dashboard",
  use: { baseURL: "http://127.0.0.1:4173", locale: "en-US" },
  webServer: {
    command: "npm run dev -- --config tests/browser/vite.config.js --host 127.0.0.1 --port 4173 --strictPort",
    cwd: projectRoot,
    url: "http://127.0.0.1:4173/tests/browser/dashboard.html",
  },
});

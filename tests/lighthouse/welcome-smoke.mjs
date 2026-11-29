import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

const server = await preview({
  configFile: fileURLToPath(new URL("./vite.config.js", import.meta.url)),
  preview: { host: "127.0.0.1", port: 0 },
});

try {
  const browser = await chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" });
  try {
    const page = await browser.newPage({ locale: "en-US" });
    await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
    // This is a pre-collection script, not a test file: a locator wait throws if the element
    // does not become visible, which stops the Lighthouse run.
    const visible = { state: "visible", timeout: 5_000 };
    await page.getByRole("heading", { level: 1, name: "Start your healthier life with small steps", exact: true })
      .waitFor(visible);
    await page.getByRole("button", { name: "Log In", exact: true }).waitFor(visible);
    console.log("Welcome smoke passed: the heading and Log In button are visible.");
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}

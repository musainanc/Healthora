import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

// Each marker belongs to a test adapter, a development fallback or a retired demo screen.
const forbiddenMarkers = [
  ["E2E Firebase adapter session key", "healthora.e2e."],
  ["browser fixture session key", "healthora-test-"],
  ["E2E fixture token prefix", "e2e-token-"],
  ["E2E adapter message", "synthetic E2E account"],
  ["development API origin", "127.0.0.1:3000"],
  ["session-only demo goal action", "applyMeasurements"],
  ["session-only demo goal notice", "sessionOnly"],
  ["session-only demo height form", "height-form"],
  ["coming-soon placeholder view", "upcoming-features"],
  ["coming-soon placeholder label", "comingSoon"],
];

async function productionBundle() {
  const result = await build({
    root,
    configFile: fileURLToPath(new URL("../vite.config.js", import.meta.url)),
    envDir: false,
    logLevel: "silent",
    build: { write: false, emptyOutDir: false },
  });
  const outputs = (Array.isArray(result) ? result : [result]).flatMap(({ output }) => output);
  return outputs
    .filter(({ fileName }) => /\.(?:js|css|html)$/.test(fileName))
    .map((file) => ({ fileName: file.fileName, text: file.type === "chunk" ? file.code : String(file.source) }));
}

test("the production bundle contains the integrated screens and no test, development or demo paths", async () => {
  const files = await productionBundle();
  const bundle = files.map(({ text }) => text).join("\n");

  for (const view of ["dashboard-main", "calendar", "nutrition-plans", "weight-goal", "assistant"]) {
    assert.match(bundle, new RegExp(`id:["'\`]${view}["'\`]`), `missing ${view} view`);
  }
  for (const [label, marker] of forbiddenMarkers) {
    const file = files.find(({ text }) => text.includes(marker));
    assert.equal(file, undefined, `${label} (${marker}) found in ${file?.fileName}`);
  }
});

test("the page links the Healthora leaf icons and no longer the cached Vite favicon path", async () => {
  const html = (await productionBundle()).find(({ fileName }) => fileName === "index.html").text;
  for (const icon of ["/healthora-icon.svg", "/favicon-32.png", "/icon-192.png", "/apple-touch-icon.png"]) {
    assert.ok(html.includes(`href="${icon}"`), icon);
    assert.ok(existsSync(fileURLToPath(new URL(`../public${icon}`, import.meta.url))), `public${icon}`);
  }
  assert.ok(!html.includes("/favicon.svg"));
  assert.ok(!html.includes("viewport-fit=cover"));
});

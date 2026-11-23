import { readFile, writeFile, appendFile } from "node:fs/promises";
import { basename, join } from "node:path";

const directory = "node_modules/.cache/healthora-lighthouse/reports";
const manifest = JSON.parse(await readFile(join(directory, "manifest.json"), "utf8"));
const categories = ["performance", "accessibility", "best-practices"];
const filenames = manifest.map(({ jsonPath }) => basename(jsonPath));
if (filenames.length !== 3 || new Set(filenames).size !== 3) {
  throw new Error("Expected three distinct Lighthouse reports for the public baseline.");
}

const runs = await Promise.all(filenames.map(async (file) => {
  const report = JSON.parse(await readFile(join(directory, file), "utf8"));
  const url = new URL(report.requestedUrl);
  if (report.runtimeError || report.finalDisplayedUrl !== report.requestedUrl ||
      url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Lighthouse must complete a navigation of the local public welcome page.");
  }
  const scores = categories.map((category) => report.categories?.[category]?.score);
  if (scores.some((score) => !Number.isFinite(score) || score < 0 || score > 1) ||
      !Number.isFinite(report.audits?.["largest-contentful-paint"]?.numericValue)) {
    throw new Error("Lighthouse did not produce scores for all public baseline categories.");
  }
  return scores.map((score) => Math.round(score * 100));
}));

const median = categories.map((_, column) => runs.map((run) => run[column]).sort((a, b) => a - b)[1]);
const markdown = [
  "## Lighthouse CI public baseline",
  "",
  "Mobile navigation of the built welcome page at `/`. Scores are out of 100.",
  "",
  "| Run | Performance | Accessibility | Best Practices |",
  "| --- | ---: | ---: | ---: |",
  ...runs.map((scores, index) => `| ${index + 1} | ${scores.join(" | ")} |`),
  `| **Median** | ${median.join(" | ")} |`,
  "",
].join("\n");
await writeFile(join(directory, "summary.md"), markdown);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
console.log(markdown);

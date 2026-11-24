# T08 Lighthouse CI baseline

[Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci/blob/main/docs/configuration.md) runs three simulated mobile navigations of the signed-out welcome page at `/`. It reports Performance, Accessibility, and Best Practices. The suite serves the Vite production output from loopback. The measurement build uses the normal plugins and disables loading or embedding Vite environment values, including local Firebase and API configuration.

## Run and compare

Use Node.js 22.19 or newer and Chrome or Chromium. From the repository root run:

```sh
npm ci --ignore-scripts
npm run test:lighthouse
```

Set `CHROME_PATH` to the executable when using Chromium or a nonstandard Chrome installation. The command builds into `node_modules/.cache/healthora-lighthouse/dist`. Before collection, Playwright opens that same build and requires a visible signed-out welcome heading and Log In button. A missing heading or button stops the run before Lighthouse starts. The command then collects three reports, exports HTML and JSON to the filesystem, and prints the median scores. Open `node_modules/.cache/healthora-lighthouse/reports/summary.md` for the latest run. Its adjacent `manifest.json` lists the current run's three HTML and JSON pairs.

For pushes to `main` and [CI runs on PRs](TEST_PLAN.md#automated-checks-and-ci-triggers) targeting `main`, open **Actions → Lighthouse CI**. The job summary shows the three scores and their medians. Download the `lighthouse-<sha>-<attempt>` artifact from that run for the reports. Artifacts use repository access and expire after 14 days. The job fails if the build or audits fail, a report is missing, or a score cannot be read. It records scores without score-based pass/fail thresholds during the baseline phase.

Compare the PR and `main` on the same runner and mobile settings. Inspect the underlying audits when a score changes. Record several comparable `main` runs and agree on project-specific budgets before turning score changes into CI failures or requiring the check for merge.

## First local measurement

On 2026-11-23, three runs from the T08 working tree based on `a35290b` used Lighthouse CI 0.16.1, Lighthouse 13.6.0, Chrome 158.0.8127.36, and Node.js 24.21.0 on macOS arm64.

| Page | Runs | Median performance | Median accessibility | Median best practices |
| --- | ---: | ---: | ---: | ---: |
| Signed-out welcome | 3 | 100 | 92 | 100 |

The welcome page had a color-contrast finding. Use the first successful `main` Actions run as the CI reference. Machine, browser, and throttling differences can affect comparisons with local results.

## Signed-in follow-up

Add separate authenticated measurements as G25, G30, and G33 land. Use an isolated Firebase Auth emulator setup or an approved staging test session with a synthetic profile, plan, weights, and check-ins. Seed the staging account through existing test setup and sign in from the measurement browser. Verify that each measured route renders its expected signed-in screen before accepting the report.

Measure the dashboard load first, then the calendar and progress chart on mobile. Use a fixture with enough history to exercise the chart and the calendar's monthly view. Wait for each route's initial API-backed content as part of its scenario. For interactions reached after navigation, use a separate Lighthouse user flow. Keep credentials in the approved test environment, and store only synthetic and credential-free reports in access-controlled artifacts. The signed-out results above cover the welcome page.

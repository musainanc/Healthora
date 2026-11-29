# Healthora testing — start here

This folder holds Healthora's final test results. The full report is **[SOFTWARE_TESTING_REPORT.md](SOFTWARE_TESTING_REPORT.md)**. This page summarizes the most important tests, their results, and how to read them.

All CI numbers come from the runs for `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) (2026-11-29). Later changes (PR #122 and this PR) ran in their own checks.

## Results at a glance

| Area | Result | How to read it |
| --- | --- | --- |
| Automated tests | 482 passed, 0 failed, 0 skipped (491 with #122 and this PR) | Unit, SQL integration, browser and end-to-end tests all run on PRs and on every push to `main` |
| Requirements coverage | FR 34 of 34, BR 12 of 12, NFR 9 of 9 | Each requirement type is reported separately. Each requirement is linked to at least one passing test, and 29 of 34 functional requirements are tested at two or more levels |
| Code coverage | 87.75% lines, 81.05% branches (combined) | Unit-level only. Database and process code is exercised by SQL and E2E tests that are not counted here |
| Performance (k6) | Dashboard p95 237 ms on staging at the current revision; all endpoints below 300 ms. Local ramp to 50 users: no latency growth, 0% errors | NFR-01 is met. The ramp ran locally and shows headroom, not the maximum throughput |
| Frontend (Lighthouse) | 100 Performance, 100 Accessibility, 100 Best Practices | Signed-out welcome page only. The earlier color-contrast failure is gone after the redesign |
| Security CI | 0 high or critical advisories, no leaked secrets, security tests passed | Dependency, secret and API-boundary checks gate every PR |
| Penetration test (ZAP + manual) | Local stack: API 0 alerts in 119 active rules; frontend 0 Medium after fix; 18 of 18 manual attacks blocked. Staging: no High or Medium, HSTS Low fixed; 17 of 17 manual attacks blocked; 0 CSP violations in signed-in flows | The only findings were browser security headers, all fixed or accepted with a rationale |
| SonarQube | Quality Gate passed with **0 open issues** on `main` at `86d77e6`. Overall code: security rating A, 86.0% coverage, 2.6% duplication | The 22 issues reported at `c7616ac` (none Blocker or High reliability or security) were all resolved by PR #122 |

## The most important tests

| Test | What it proves | Result |
| --- | --- | --- |
| Two-account isolation: [`schema.test.js`](../../backend/test/integration/schema.test.js), [`app-contract.test.js`](../../backend/test/app-contract.test.js), manual PEN-04 to PEN-09 | One user can never see or change another user's health data. Foreign resources look identical to missing ones (same 404) | Passed |
| Atomic plan save: "a failed commit of an incomplete plan rolls back…" | A failure never leaves a half-saved 21-day plan; retries never create duplicates | Passed |
| 21-day cycle: days 21, 22 and 43 → plan days 21, 1, 1 | The cyclic calendar has no off-by-one error and uses Istanbul dates | Passed |
| Check-in racing plan activation, in both lock orders | Concurrent requests cannot attach an answer to the wrong plan | Passed |
| Transient PDF: temporary directory empty after every upload; personal rows dropped before the model | Blood-test PDFs are really never stored, and personal details never reach the AI | Passed |
| AI outage: 503 → 502, timeout → 504, retry without duplicates | A Gemini failure degrades only the assistant | Passed |
| 26 end-to-end journeys (real React production build + Express + PostgreSQL) under the production CSP | Frontend, API contract and database agree on every use case, and the security headers break no screen | Passed |

Each of these is explained in [section 8 of the report](SOFTWARE_TESTING_REPORT.md#8-important-tests-results-and-interpretation).

## Folders

| Folder | Contents |
| --- | --- |
| [coverage/](coverage/README.md) | Traceability matrix, requirements coverage, code coverage, raw CI coverage summaries |
| [non-func-tests/](non-func-tests/README.md) | k6, Lighthouse, security and ZAP penetration test results, local and on staging |
| [quality/](quality/README.md) | SonarQube results, the 22 resolved issues with severity and fix, duplication, dated Quality Gate copies |
| [figures/](figures/README.md) | Report figures and how each was produced |

Task-level procedures (how each test type is set up and run) are in [`docs/testing/`](../testing/README.md).

# Healthora testing — start here

This folder holds Healthora's final test results. The full report is **[SOFTWARE_TESTING_REPORT.md](SOFTWARE_TESTING_REPORT.md)**. This page summarizes the most important tests, their results, and how to read them.

All CI numbers come from the runs for `main` at [`b3811d9`](https://github.com/musainanc/Healthora/commit/b3811d9151d0f6b0e8d2bb90b47843f6e7754e71) (2026-11-26).

## Results at a glance

| Area | Result | How to read it |
| --- | --- | --- |
| Automated tests | 422 passed, 0 failed, 0 skipped | Unit, SQL integration, browser and end-to-end tests all run on every PR and every push to `main` |
| Requirements coverage | 77 of 77 (100%): UC, FR, BR, NFR and acceptance scenarios | Each requirement is linked to at least one passing test. 29 of 34 functional requirements are tested at two or more levels |
| Code coverage | 85.35% lines, 80.08% branches (combined) | Unit-level only. Database and process code is exercised by SQL and E2E tests that are not counted here |
| Performance (k6) | Dashboard p95 201 ms on staging; all endpoints below 300 ms | NFR-01 is met with a margin of about one third |
| Frontend (Lighthouse) | 100 Performance, 92 Accessibility, 100 Best Practices | The single failed audit is color contrast on the welcome page |
| Security CI | 0 high or critical advisories, no leaked secrets, security tests passed | Dependency, secret and API-boundary checks gate every PR |
| Penetration test (ZAP + manual) | API: 0 alerts in 119 active rules. Frontend: 0 Medium after fix. 18 of 18 manual attacks blocked | The only real finding was missing browser security headers, which were fixed and re-scanned |
| SonarQube | Quality Gate passed: security A, 0 hotspots, 87.5% new-code coverage | Main went from 3 failing conditions to 0. Every fix is listed with its reason |

## The most important tests

| Test | What it proves | Result |
| --- | --- | --- |
| Two-account isolation: [`schema.test.js`](../../backend/test/integration/schema.test.js), [`app-contract.test.js`](../../backend/test/app-contract.test.js), manual PEN-04 to PEN-09 | One user can never see or change another user's health data. Foreign resources look identical to missing ones (same 404) | Passed |
| Atomic plan save: "a failed commit of an incomplete plan rolls back…" | A failure never leaves a half-saved 21-day plan; retries never create duplicates | Passed |
| 21-day cycle: days 21, 22 and 43 → plan days 21, 1, 1 | The cyclic calendar has no off-by-one error and uses Istanbul dates | Passed |
| Check-in racing plan activation, in both lock orders | Concurrent requests cannot attach an answer to the wrong plan | Passed |
| Transient PDF: temporary directory empty after every upload | Blood-test PDFs are really never stored | Passed |
| AI outage: 503 → 502, timeout → 504, retry without duplicates | A Gemini failure degrades only the assistant | Passed |
| 25 end-to-end journeys (real React + Express + PostgreSQL) | Frontend, API contract and database agree on every use case | Passed |

Each of these is explained in [section 8 of the report](SOFTWARE_TESTING_REPORT.md#8-important-tests-results-and-interpretation).

## Folders

| Folder | Contents |
| --- | --- |
| [coverage/](coverage/README.md) | Traceability matrix, requirements coverage, code coverage, raw CI coverage summaries |
| [non-func-tests/](non-func-tests/README.md) | k6, Lighthouse, security and ZAP penetration test results |
| [quality/](quality/README.md) | SonarQube results, issue table and mitigation, dated Quality Gate copy |

Task-level procedures (how each test type is set up and run) are in [`docs/testing/`](../testing/README.md).

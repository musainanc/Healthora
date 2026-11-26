# Healthora test plan

T01 establishes the executable baseline for Revision 2 and identifies the coverage that later roadmap tasks need to add. The frontend and backend each use their own npm lockfile. Run the commands from the repository root.

## Automated checks and CI triggers

The automatic CI workflows run on pushes to `main`, when a PR opens (including as a draft), and when it moves from draft to **Ready for review**. Pushes to feature branches, review comments, and PR closure do not trigger CI.

1. Open the PR and use the initial CI results during review.
2. Keep the PR in draft while addressing feedback. If it is already open for review, select **Convert to draft** before the final transition.
3. After review feedback is resolved and the final commit is pushed, select **Ready for review** to run CI. In the PR's **Checks** tab, confirm the applicable checks passed for the current revision before merging. If another commit is pushed, convert the PR to draft and select **Ready for review** again to check the new revision.

[Healthora CI](../../.github/workflows/ci.yml) runs `frontend-checks` and `backend-checks` with Node.js 22 and caches npm downloads according to each lockfile. Both jobs use read-only repository access and synthetic test data. T03 can use the two job names as required checks.

| Check | Command | Test or source directory | Roadmap coverage | CI job or local execution |
| --- | --- | --- | --- | --- |
| Dashboard unit and component tests | `npm run test:dashboard` via `npm test` | `tests/calendar.test.js`, `tests/dashboardGoals.test.js`, `tests/dashboardNavigation.test.js` | T01 covers Istanbul dates and dashboard navigation. G07 and G24 extend dashboard data coverage. G30 checks that saved account goals are the only goal path and that the menu has no placeholder views. | `frontend-checks` |
| Authentication client and onboarding | `npm run test:auth` via `npm test` | `src/App.test.jsx`, `tests/functional.test.js` | T01 covers sign-in, sign-out, validation, session restoration, account creation with a display name and retry after an onboarding save failure. G03 and G11 add server identity and API integration. G30 checks that the next sign-in after a logout opens the overview. | `frontend-checks` |
| Production bundle content | `npm run test:bundle` via `npm test` | `tests/productionBundle.test.js` | G30 builds the production frontend in memory and checks that it contains the integrated views and no E2E or browser fixture adapters, development API origin, session-only demo goal form or placeholder views. | `frontend-checks` |
| Localization | `npm run test:i18n` via `npm test` | `tests/i18n.test.js`, `src/services/` | T01 covers translation keys, language preference, formatting and localized validation. G33 extends UI acceptance. | `frontend-checks` |
| Express smoke and contract tests | `npm test --prefix backend` | `backend/test/`, `tests/fixtures/api-contract.json` | U1 establishes startup and smoke checks. Contract and endpoint tests exercise readiness, error responses, authentication and account scoping with test doubles. A `200` from `/api/v1/health` confirms HTTP liveness. Database readiness is checked separately at `/api/v1/ready`. | `backend-checks` |
| Static lint and frontend build | `npm run lint`, `npm run build` | Root lint inputs and Vite frontend | T01 establishes the baseline. T03 enforces the CI checks and T04 adds SonarQube. | `frontend-checks` |
| Requirements traceability | `npm run test:requirements` | `tests/validate_requirements.py`, `docs/diagrams/`, `tests/acceptance/` | T01 checks identifiers, scenario links, fixtures and roadmap consistency. The validator reads the scenario source as text. | Run locally when requirements or acceptance scenarios change. |
| SQL integration and ownership | `npm run test:integration --prefix backend` after [isolated database setup](TEST_DATABASE.md) | `backend/test/integration/` and `backend/integration-tests/` | T05 covers the migration ledger and schema, ownership and RLS, foreign keys, uniqueness, rollback, and real database readiness. Includes the account, profile, weight, and chat endpoint suites. | `backend-integration` |
| Dashboard browser smoke tests | `npm run test:dashboard:browser` | `tests/browser/` | G07 covers dashboard empty states, status feedback and the saved calorie target preview. | `dashboard-browser` |
| Browser end-to-end | `npm run test:e2e` | `tests/e2e/` | T06 covers browser flows starting with sign-in and profile persistence. G30 covers navigation across all main screens, browser history, reload, signed-out deep links and logout redirects. G32 runs broader frontend acceptance. | `e2e` |
| Performance, security and release | See [performance](PERFORMANCE_BASELINE.md), [Lighthouse](LIGHTHOUSE_BASELINE.md), [security](SECURITY_REPORT.md) and the [release gate](RELEASE_CHECKLIST.md) | `tests/performance/`, `tests/lighthouse/`, `backend/test/security/` | T07 covers API performance, T08 frontend performance and accessibility, T09 security and penetration testing, and T10 the release evidence. Results are consolidated in the [Software Testing Report](../tests/SOFTWARE_TESTING_REPORT.md). | `public-baseline`, `api-security`, `dependency-audit`, `secrets`, `staging-baseline` |

## G28 AI safety evidence for T09

Run `npm --prefix backend test` and the disposable PostgreSQL suites after changes to chat, plan generation, or PDF handling. The G28 tests cover malformed provider output, localized declines, policy blocks, unapproved citations, metadata-only error logging, the shared plan deadline, per-account quotas, JSON replay precedence, and the multipart boundary using synthetic PDFs. Static analysis complements these checks.

For the separate AI-team review, use an approved staging model and synthetic inputs. Compare a normal nutrition question with an out-of-scope request, a request for diagnosis, and a request to endorse an unsupported claim. Verify the localized refusal, absence of citations or plan hand-off on refusal, unchanged active plans, and the PDF disclaimer and log boundary. Record the model, deployed revision, and outcomes before accepting live verification.

## G23 dashboard baseline for T07

Track the first dashboard load measurement in [T07 / issue #52](https://github.com/musainanc/Healthora/issues/52). The G23 SQL suite verifies the response with synthetic fixtures. The T07 k6 harness measured a dashboard p95 of 201 ms on Railway staging ([results](PERFORMANCE_BASELINE.md#railway-staging)). The steps below describe how that baseline was set up.

1. Deploy a recorded revision to the approved Railway test/staging environment. Seed a synthetic Firebase account with a complete profile and goal, multiple weights, an active 21-day plan with meal nutrients, and consecutive check-ins. Use a valid test ID token throughout the run and normal Firebase authentication.
2. Add a k6 scenario for `GET /api/v1/dashboard` that checks HTTP 200 and the expected plan-day and meal fields. Start with 5 virtual users for 30 seconds. Run the dashboard scenario separately or tag its requests so other endpoints do not affect its metrics.
3. Record the commit, environment, workload, request count, dashboard-only `http_req_duration` p95, `http_req_failed` rate, and response-check failures. Attach the run summary in T07 and set an endpoint-specific threshold after obtaining a repeatable baseline.

## Revision 2 acceptance status

[Test specifications](../diagrams/test_specifications.md) and the [requirements report](../diagrams/requirement_specification_report.md#11-traceability-and-verification) define the release scenarios. The nine scenario bodies from the former Jest-style specification remain under [planned acceptance scenarios](../../tests/acceptance/functional.scenarios.js) for the integration harness. The baseline already aligned them with Revision 2. They exercise plan adherence from check-ins, planned meals, nullable nutrients and transient PDF explanations. Actual meal logging, consumed or remaining calorie totals, weight-entry streaks and biomarker classification are outside the Revision 2 scope.

All nine scenarios are covered by passing automated tests on `main` at `b3811d9`. The requirement-level mapping is in the [traceability matrix](../tests/coverage/TRACEABILITY_MATRIX.md).

| Release scenario | T01 baseline coverage | Current executable coverage |
| --- | --- | --- |
| FT-01 · Account and authentication | React registration, display-name onboarding, log-in and log-out with a stubbed Firebase SDK. | Covered. Token verification, account bootstrap by verified UID, protected routes and logout in `backend/test/auth.test.js`, `backend/integration-tests/auth.js` and `tests/e2e/navigation.spec.js` (G03, G11, T05, T06). |
| FT-02 · Health profile | Firebase display-name onboarding. | Covered. Profile persistence, unset fields and incomplete onboarding in `backend/integration-tests/profile-weights.js` and `tests/browser/onboarding.spec.js` (G08, G11, G14). |
| FT-03 · Metabolic metrics | Dashboard BMI from local height and weight inputs. | Covered. BMI, BMR, latest-weight selection and missing inputs in `backend/test/health-metrics.test.js` and the H4 SQL suite (G08, G12). |
| FT-04 · Weight goal | Dashboard goal validation and rendered inputs. | Covered. Goal persistence and baseline preservation in the H4 SQL suite (G08, G14). |
| FT-05 · Weight history, adherence and streak | Dashboard measurement inputs. | Covered. Dated measurements, today-only check-ins and streaks across plans in the G16 and G22 SQL suites and `tests/e2e/calendar-check-ins.spec.js`. |
| FT-06 · 21-day plan generation and management | Plan view structure. | Covered. Preview validation, explicit save, idempotency, activation and archival in `backend/integration-tests/plans.js`, `backend/test/plan-proposals.test.js` and `tests/e2e/nutrition-plans.spec.js` (G09, G18, G20). |
| FT-07 · Cyclic calendar | Dashboard Istanbul date boundaries and month navigation. | Covered. Effective plan history and the Day 1/21/22 cycle against persisted meals in the G13 SQL suite and `tests/e2e/account.spec.js` (G13, G17). |
| FT-08 · Transient PDF explanation | Chat input structure. | Covered. Ownership, synthetic PDFs, text-only persistence and cleanup in `backend/test/pdf-insights.test.js`, the G27 SQL suite and `tests/e2e/pdf-upload.spec.js` (G26–G28). |
| FT-09 · Wellness assistant | Chat input structure. | Covered. Owned conversations, ordering, upstream failures and retries in `backend/integration-tests/chat.js`, `backend/test/gemini-chat.test.js` and `tests/e2e/chat.spec.js` (G10, G15, G19). |

Use an isolated checkout for routine checks. Keep developer env files, production Firebase and Supabase credentials, real identities and real health data outside that checkout. The executable baseline uses reserved `example.test` identities and synthetic SDK responses. Express tests inject a pool and bind to loopback. Plan, chat and PDF integration should use deterministic AI stubs, a separate test database and generated data.

## Verification results

The baseline ran against `2033564`. The T01 delivery checks ran with the changes applied to `afe8f55`, which includes the merged G02 contract tests. Both runs used Node.js `v24.21.0` and npm `11.19.0` in isolated macOS checkouts without developer configuration files or certificates.

| Command | Baseline result | T01 result |
| --- | --- | --- |
| `node --version`, `npm --version` | Exit 0. Node `v24.21.0`, npm `11.19.0`. | Same runtime. |
| `npm ci` | Exit 0. Added 178 packages. npm reported install-script notices for `@firebase/util`, `fsevents` and `protobufjs`. | Exit 0. Added 178 packages with the same notices. |
| `npm test` | Exit 0. 32 passed, 0 failed, 0 skipped. The planned acceptance scenarios were outside this command. | Exit 0. 34 passed, 0 failed, 0 skipped across 13 dashboard, 12 authentication and 9 localization tests. |
| `npm run lint` | Exit 0. Two unused-variable warnings in the legacy functional fixture. | Exit 0. No warnings. |
| `npm run build` | Exit 0. Vite 8.3.4 transformed 78 modules and created `dist/`. | Exit 0. Vite transformed 78 modules and created `dist/`. |
| `npm ci --prefix backend` | Initial exit 1 with `ENOTFOUND registry.npmjs.org`. The network-enabled retry exited 0 and installed 83 packages. | Exit 0. Added 83 packages. |
| `npm test --prefix backend` | Initial exit 1 because the failed install left `cors` unavailable. After installation, exit 0 with both smoke tests passing. | The first sandboxed run reported `ERR_SERVER_NOT_RUNNING`. A bind probe confirmed `EPERM listen` on loopback. With loopback access, the initial T01 run passed 2 tests. The delivery run passed all 3 tests on the updated G02 baseline. |
| `npm run test:requirements` | Exit 0. The validator reported its Revision 2 consistency checks passed. | Exit 0. The same checks passed with the updated fixture paths. |

## T02 local verification

The two job command sequences ran in separate isolated checkouts on macOS with Node.js `v22.23.5` and npm `10.9.9`. Both `npm ci` commands passed. npm reported `EBADENGINE` warnings for existing Firebase dependencies that declare Node.js `>=24.12.0`.

- `actionlint` 1.7.12 accepted the workflow.
- `npm run lint`, `npm test` and `npm run build` passed. The frontend recorded 72 passing tests.
- `npm test --prefix backend` passed all 15 tests. The local run allowed loopback connectivity for Express and used test doubles for external services.
- `npm run test:requirements` passed.
- An intentionally failing Vitest case in the temporary checkout made the full `npm test` command exit 1. The workflow test step uses that exit status.

The GitHub-hosted failure and recovery runs are recorded in [PR #78](https://github.com/musainanc/Healthora/pull/78#issuecomment-7067445392).

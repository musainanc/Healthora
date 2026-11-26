# Healthora — Software Testing Report

| | |
| --- | --- |
| Project | Healthora, a health and nutrition web application (CMPE 331) |
| Repository | [musainanc/Healthora](https://github.com/musainanc/Healthora) |
| Tested revision | `main` at [`b3811d9`](https://github.com/musainanc/Healthora/commit/b3811d9151d0f6b0e8d2bb90b47843f6e7754e71) (2026-11-26) |
| Report date | 2026-11-26 |
| Test basis | [Requirement Specification Report](../diagrams/requirement_specification_report.md), [Test Specifications](../diagrams/test_specifications.md), [API contract](../backend/API_CONTRACT.md), [AI contract](../backend/AI_CONTRACT.md), [data model](../backend/DATA_MODEL.md) |
| Supporting artifacts | [Traceability matrix](coverage/TRACEABILITY_MATRIX.md) · [Code coverage](coverage/CODE_COVERAGE.md) · [Non-functional tests](non-func-tests/NON_FUNCTIONAL_TESTS.md) · [SonarQube results](quality/SONARQUBE_RESULTS.md) |

## Contents

1. [Summary](#1-summary)
2. [Scope and test basis](#2-scope-and-test-basis)
3. [Test strategy and infrastructure](#3-test-strategy-and-infrastructure)
4. [Unit tests and requirements traceability](#4-unit-tests-and-requirements-traceability)
5. [Code coverage](#5-code-coverage)
6. [Non-functional testing](#6-non-functional-testing)
7. [Static analysis with SonarQube](#7-static-analysis-with-sonarqube)
8. [Important tests, results and interpretation](#8-important-tests-results-and-interpretation)
9. [Test design techniques](#9-test-design-techniques)
10. [Test-driven development and regression evidence](#10-test-driven-development-and-regression-evidence)
11. [Defects found and finding management](#11-defects-found-and-finding-management)
12. [Limitations and future work](#12-limitations-and-future-work)
13. [Artifact index and how to reproduce](#13-artifact-index-and-how-to-reproduce)

## 1. Summary

Healthora is tested at seven levels: frontend unit and component tests, backend unit and contract tests, integration tests against a real PostgreSQL database, browser tests, full end-to-end tests, non-functional tests (performance, accessibility, security, penetration), and static analysis. All automated suites run in GitHub Actions on every pull request to `main` and every push to `main`.

**Results at `b3811d9`.** All suites passed:

| Suite | Tests | Result | Evidence |
| --- | ---: | --- | --- |
| Frontend unit and component (Vitest) | 136 | Passed | [Healthora CI](https://github.com/musainanc/Healthora/actions/runs/45872189109) |
| Frontend `node:test` (calendar, goals, navigation, i18n, production bundle) | 20 | Passed | same run |
| Backend unit and API contract | 187 | Passed | same run |
| Browser end-to-end (React + Express + PostgreSQL, Chromium) | 25 | Passed | same run |
| PostgreSQL integration (real migrations, RLS, transactions) | 40 | Passed | [Backend SQL integration](https://github.com/musainanc/Healthora/actions/runs/45872189137) |
| Dashboard and onboarding browser tests | 8 | Passed | [Dashboard browser checks](https://github.com/musainanc/Healthora/actions/runs/45872189111) |
| API security boundary, PDF residue, ownership and quotas | 3 + 1 + 40 | Passed | [Security checks](https://github.com/musainanc/Healthora/actions/runs/45872189250) |
| Dependency audit (frontend, backend) | — | 0 high or critical | same run |
| Secret scan (Gitleaks, full history) | — | No leaks found | same run |
| Lighthouse CI (3 mobile runs) | — | Performance 100, Accessibility 92, Best Practices 100 | [Lighthouse CI](https://github.com/musainanc/Healthora/actions/runs/45872189001) |
| SonarQube Cloud Quality Gate | — | Passed. Security A, 0 hotspots, 87.5% new-code coverage | [SonarQube](https://github.com/musainanc/Healthora/actions/runs/45872189306) |
| k6 performance baseline on Railway staging | 4 endpoints | All p95 under 300 ms, 0% errors | [PR #100](https://github.com/musainanc/Healthora/pull/100) |
| Coverage generator self-tests | 3 | Passed | [SonarQube](https://github.com/musainanc/Healthora/actions/runs/45872189306) |
| OWASP ZAP penetration test (passive and authenticated active) and 18 manual attacks | 92 URLs, 18 requests | 0 High, 0 Medium after fix; 18/18 attacks blocked | [ZAP results](non-func-tests/zap-2026-11-26/README.md) |

![Figure 1. All CI checks passing for one commit](figures/fig-01-github-checks.png)

*Figure 1. All CI checks passing for the same commit.*

All CI numbers in this report come from the runs for `b3811d9`. The k6 baseline (2026-11-23) and the ZAP test (2026-11-26) were run separately and carry their own dates.

**Key figures.**

- **422** automated test cases, 0 failing and 0 skipped.
- **Requirements coverage 100%** (77 of 77): 9 use cases, 34 functional requirements, 12 business rules, 9 non-functional requirements and 13 acceptance scenarios, each linked to passing tests.
- **Code coverage**: 85.35% of lines and 80.08% of branches across frontend and backend. Frontend lines rose from 50.21% to 83.84% and backend lines from 64.83% to 86.31% during the project.
- **Performance**: the heaviest endpoint (dashboard) has a p95 of 201 ms on staging, against a 300 ms requirement.
- **Quality**: the SonarQube Quality Gate on `main` passes after the team resolved every coverage, duplication and security condition.
- **Security**: ZAP found no vulnerability in the API. The frontend's missing security headers were fixed and verified by a re-scan.

![Figure 2. Requirements covered by passing tests](figures/fig-02-requirements-coverage.png)

*Figure 2. Requirements covered by passing tests, by category (77 of 77).*

## 2. Scope and test basis

### 2.1 What is tested

Healthora supports Firebase-authenticated accounts, health profiles, BMI and BMR estimates, weight goals and history, a persistent user-approved 21-day meal plan with a cyclic calendar and daily Yes/No check-ins, an AI wellness assistant (Gemini), and transient blood-test PDF interpretation. The system has three parts:

- **Frontend:** React 19 and Vite 8 (`src/`).
- **Backend:** Node.js and Express REST API under `/api/v1` (`backend/`).
- **Database:** PostgreSQL on Supabase with a nine-table schema and row-level security (`database/migrations/`).

Every requirement in the Requirement Specification Report is in scope: FR-01 to FR-34 and NFR-01 to NFR-09. The functional acceptance scenarios FT-01 to FT-09 correspond to user stories US-01 to US-09 and use cases UC-01 to UC-09. NFT-01 to NFT-04 are the non-functional acceptance scenarios.

### 2.2 Testing roadmap

Testing was planned as ten tasks (T01–T10), each tracked as a GitHub issue and delivered through a reviewed pull request:

| Task | Deliverable | Issue | PR |
| --- | --- | --- | --- |
| T01 | Executable test baseline and [test plan](../testing/TEST_PLAN.md) | [#24](https://github.com/musainanc/Healthora/issues/24) | [#72](https://github.com/musainanc/Healthora/pull/72) |
| T02 | GitHub Actions CI for every push and PR | [#25](https://github.com/musainanc/Healthora/issues/25) | [#78](https://github.com/musainanc/Healthora/pull/78) |
| T03 | PR quality checks and the merge review rule | [#27](https://github.com/musainanc/Healthora/issues/27) | [decision](https://github.com/musainanc/Healthora/issues/27#issuecomment-7077207545) |
| T04 | SonarQube Cloud analysis, coverage and Quality Gate | [#28](https://github.com/musainanc/Healthora/issues/28) | [#87](https://github.com/musainanc/Healthora/pull/87) |
| T05 | Isolated PostgreSQL integration tests | [#29](https://github.com/musainanc/Healthora/issues/29) | [#84](https://github.com/musainanc/Healthora/pull/84) |
| T06 | Playwright end-to-end tests | [#39](https://github.com/musainanc/Healthora/issues/39) | [#80](https://github.com/musainanc/Healthora/pull/80) |
| T07 | k6 backend performance tests | [#52](https://github.com/musainanc/Healthora/issues/52) | [#100](https://github.com/musainanc/Healthora/pull/100) |
| T08 | Lighthouse CI frontend performance and accessibility | [#54](https://github.com/musainanc/Healthora/issues/54) | [#104](https://github.com/musainanc/Healthora/pull/104) |
| T09 | Security, dependency, secret and OWASP checks | [#60](https://github.com/musainanc/Healthora/issues/60) | [#112](https://github.com/musainanc/Healthora/pull/112) |
| T10 | Pre-production release quality gate | [#65](https://github.com/musainanc/Healthora/issues/65) | [#113](https://github.com/musainanc/Healthora/pull/113) |

All ten issues are closed. Feature tasks G01–G31 added the tests for their own behavior. G29 ([#106](https://github.com/musainanc/Healthora/pull/106)) and G31 ([#111](https://github.com/musainanc/Healthora/pull/111)) verified the unified API contract and the backend edge cases.

### 2.3 Test data and safety rules

- Only **synthetic** identities (`example.test` addresses), profiles, health records and blood-test PDFs are used. No real health data or production credentials enter any test.
- Paid AI calls are replaced by **deterministic stubs** in CI. Gemini adapters are tested with controlled responses, timeouts and failures.
- Database tests use a **disposable PostgreSQL 18** service per CI run. A database marker check prevents the suites from running against any other database.
- End-to-end failure artifacts (screenshots, traces) are **redacted** before upload and expire after 7 days.

## 3. Test strategy and infrastructure

### 3.1 Test levels

| Level | Purpose | Tools | Location |
| --- | --- | --- | --- |
| Frontend unit and component | Business logic, React components, API client, localization | Vitest 5, Testing Library, jsdom, `node:test` | `src/**/*.test.*`, `tests/*.test.js` |
| Backend unit and contract | Validation, services, routes, auth middleware, AI adapters with test doubles | `node:test`, real Express on loopback | `backend/test/` |
| Security boundary | Authentication bypass, injection, XSS, oversized input | `node:test` | `backend/test/security/` |
| SQL integration | Migrations, RLS, constraints, transactions, ownership, concurrency | `node:test`, PostgreSQL 18 | `backend/test/integration/`, `backend/integration-tests/` |
| Browser | Screen behavior in a real browser with fixtures | Playwright 1.65.1, Chromium | `tests/browser/` |
| End-to-end | Real React app, real Express API, real PostgreSQL | Playwright, Chromium | `tests/e2e/` |
| Performance | API latency under a paced load; frontend load performance | k6 1.5.0, Lighthouse CI | `tests/performance/`, `tests/lighthouse/` |
| Static analysis | Bugs, vulnerabilities, code smells, coverage, duplication | SonarQube Cloud | `.github/workflows/sonarqube.yml` |
| Supply chain and secrets | Vulnerable dependencies, leaked credentials | `npm audit`, Gitleaks | `.github/workflows/security.yml` |

### 3.2 Continuous integration

![Figure 3. Continuous integration pipeline](figures/fig-03-ci-pipeline.png)

*Figure 3. Checks that run on every pull request to `main` and every push to `main`.*

| Workflow | Jobs | Trigger |
| --- | --- | --- |
| [Healthora CI](../../.github/workflows/ci.yml) | `frontend-checks` (lint, tests, build), `backend-checks`, `e2e` | Push to `main`; PR opened or marked ready |
| [Backend SQL integration](../../.github/workflows/integration.yml) | `backend-integration` | Same |
| [Dashboard browser checks](../../.github/workflows/browser.yml) | `dashboard-browser` | Same |
| [Security checks](../../.github/workflows/security.yml) | `dependency-audit` (×2), `api-security`, `secrets`, `staging-passive-baseline` | PRs and pushes; ZAP job on schedule or dispatch |
| [Lighthouse CI](../../.github/workflows/lighthouse.yml) | `public-baseline` | Push to `main`; PR opened or marked ready |
| [SonarQube](../../.github/workflows/sonarqube.yml) | `coverage`, `sonarqube` | Same |
| [Backend performance baseline](../../.github/workflows/performance.yml) | `staging-baseline` | Manual dispatch with the deployed revision |

All workflows use read-only repository permissions, actions pinned by commit SHA, and dependency installation with `--ignore-scripts`. T02 proved that the pipeline fails as intended: a deliberately failing Vitest assertion made `frontend-checks` exit with code 1 ([failing run](https://github.com/musainanc/Healthora/actions/runs/44935917135)). The release reviewer checks the job results for the exact candidate SHA as described in the [release quality gate](../testing/RELEASE_CHECKLIST.md).

### 3.3 Team responsibilities

| Member | Testing responsibility |
| --- | --- |
| Musa İnanç | Test planning, CI, AI and frontend integration tests, progress tracking |
| Saltuğ Şamcı | BMI, BMR and calorie calculation tests, frontend requirements |
| Hasan Gündüz | Database, authentication, plan and check-in tests |
| Taha Ufkun Özer | Express, profile and weight, AI gateway and PDF tests, CI verification |
| İlayda Şen | Calendar and nutrition UI tests, functional and unit tests, performance |
| Ege Timor | Authentication and security tests, SonarQube, penetration testing |

## 4. Unit tests and requirements traceability

Each unit test module targets one feature area, which corresponds to a section of the Requirement Specification Report. The full requirement-by-requirement mapping, with the exact test titles, is in the **[traceability matrix](coverage/TRACEABILITY_MATRIX.md)**.

| Requirement area | Requirements | Main unit test modules | Other levels |
| --- | --- | --- | --- |
| Accounts and authentication | FR-01 to FR-03 | `src/App.test.jsx` (TC-01 to TC-12), `src/services/apiClient.test.js`, `src/services/authMessages.test.js`, `backend/test/auth.test.js`, `backend/test/app-contract.test.js` | SQL, E2E, SEC |
| Health profile | FR-04, FR-05 | `backend/test/profile-weights.test.js`, `src/services/accountProfile.test.js`, `src/components/AccountDashboard.test.jsx` | SQL, browser |
| Metrics and goals | FR-06 to FR-10 | `backend/test/health-metrics.test.js`, `backend/test/progress.test.js`, `tests/dashboardGoals.test.js`, `tests/dashboardNavigation.test.js` | SQL |
| Weight history and check-ins | FR-11 to FR-13 | `backend/test/check-ins.test.js`, `tests/calendar.test.js`, `src/components/Dashboard.test.jsx` | SQL, E2E |
| 21-day plans and calendar | FR-14 to FR-18 | `backend/test/plan-proposals.test.js`, `backend/test/plans.test.js`, `backend/test/plan-lifecycle.test.js`, `backend/test/calendar.test.js`, `backend/test/ai-reliability.test.js`, `src/components/NutritionPlans.test.jsx` | SQL, E2E |
| Blood-test PDF | FR-19 to FR-22 | `backend/test/pdf-insights.test.js` (13), `backend/test/pdf-reader.test.js` (15), `src/components/AssistantChatPdf.test.jsx` | SQL, E2E, SEC |
| AI assistant | FR-23 to FR-29 | `backend/test/gemini-chat.test.js`, `backend/test/chat-context.test.js`, `backend/test/g28-safety.test.js`, `backend/test/ai-rate-limit.test.js`, `src/components/AssistantChat.test.jsx` (16) | SQL, E2E |
| Platform | FR-30 to FR-34 | `backend/test/server.test.js`, `tests/productionBundle.test.js`, `src/hooks/useApiRequest.test.js`, `src/services/viewSession.test.js` | SQL, E2E |

Several tests carry their requirement or task ID in the title. Examples are the login cases TC-01 to TC-12, "FT-01 client: …" in `tests/functional.test.js`, and the G and H task IDs in the SQL suites. The Python validator ([`tests/validate_requirements.py`](../../tests/validate_requirements.py), `npm run test:requirements`) checks that requirement IDs, scenario links and fixtures stay consistent across the specification documents.

**Requirements coverage:**

| Category | Covered / total | Coverage |
| --- | ---: | ---: |
| Use cases (UC-01 to UC-09) | 9 / 9 | 100% |
| Functional requirements (FR-01 to FR-34) | 34 / 34 | 100% |
| Business rules (BR-01 to BR-12) | 12 / 12 | 100% |
| Non-functional requirements (NFR-01 to NFR-09) | 9 / 9 | 100% |
| Acceptance scenarios (FT-01 to FT-09, NFT-01 to NFT-04) | 13 / 13 | 100% |
| **All** | **77 / 77** | **100%** |

29 of the 34 functional requirements are verified at two or more test levels. The matrix also has the reverse view: a [test module index](coverage/TRACEABILITY_MATRIX.md#test-module-index) that lists all 64 test modules with the requirements each one verifies and its result.

A requirement counts as covered when at least one passing automated test asserts its behavior. FR-34, NFR-08 and NFR-09 also rely on a documented procedure or review: the release backup and rollback steps for FR-34 and NFR-08, and a staging AI review for NFR-09.

## 5. Code coverage

Coverage is collected by the `coverage` job and imported into SonarQube Cloud as three LCOV reports. On the frontend, Vitest uses the V8 provider and c8 measures the `node:test` suites; the two are merged. On the backend, c8 runs with `--all`, so files the tests never load also count. The metrics are line, statement, branch and function coverage, plus SonarQube's coverage on new code. Details and per-file data: [CODE_COVERAGE.md](coverage/CODE_COVERAGE.md) and [`coverage/ci-b3811d9/`](coverage/ci-b3811d9/).

| Scope | Lines | Statements | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Frontend | 83.84% | 78.42% | 74.63% | 72.11% |
| Backend | 86.31% | 86.31% | 86.07% | 90.54% |
| **Combined** | **85.35%** | **82.84%** | **80.08%** | **77.97%** |
| SonarQube new code on `main` | 87.5% | | | |

**How to read these numbers.**

- The figures come from unit and component tests only. The 40 SQL integration tests, 25 end-to-end tests and 8 browser tests run in separate jobs, so the code they exercise is under-reported. The lowest-covered backend files are those integration tests target: the migration runner (0%), the connection pool (21%), the server bootstrap (32%) and the SQL repositories (37% and 61%).
- Core business logic has the highest coverage: health metrics, plan proposals, check-ins, PDF reading, lab output and the Gemini adapter are each at 95–100% of lines.
- Coverage is enforced on new code: every PR must keep it at 80% or higher. This kept coverage rising as features were added (frontend +33.6 and backend +21.5 percentage points since T04).

## 6. Non-functional testing

Full methods and results: [NON_FUNCTIONAL_TESTS.md](non-func-tests/NON_FUNCTIONAL_TESTS.md).

### 6.1 Performance (k6)

A k6 1.5.0 baseline measures the health, dashboard, calendar and progress endpoints with 5 virtual users for 30 seconds per phase, against a synthetic account with a full 21-day plan. Every response is checked for content, and each endpoint has its own p95 threshold.

| Endpoint | p95 on Railway staging | NFR-01 target | HTTP failures |
| --- | ---: | ---: | ---: |
| Health | 77.17 ms | 300 ms | 0% |
| Dashboard | 201.14 ms | 300 ms | 0% |
| Calendar | 92.56 ms | 300 ms | 0% |
| Progress | 99.40 ms | 300 ms | 0% |

All endpoints meet NFR-01. Locally the same endpoints respond in 3–11 ms p95, which shows that most of the staging latency is network distance. Two earlier staging runs with the backend in Virginia exceeded the dashboard threshold (about 1.5–1.7 s p95). Moving the backend to Amsterdam, close to the Frankfurt database, brought it to 201 ms with the same code.

### 6.2 Frontend performance and accessibility (Lighthouse CI)

Three simulated mobile runs on the production build of the welcome page scored **100 Performance, 92 Accessibility and 100 Best Practices** in every run. LCP was 0.8 s and CLS was 0. The only failed audit is color contrast on the welcome page, which is logged as a design follow-up. Keyboard navigation, narrow viewports and accessible status messages on the signed-in screens are verified by Playwright tests (FR-31, NFR-05).

![Figure 4. Lighthouse scores of the production welcome page](figures/fig-04-lighthouse-scores.png)

*Figure 4. Lighthouse scores of the production welcome page at `b3811d9`.*

### 6.3 Security testing

| Test | What it checks | Result at `b3811d9` |
| --- | --- | --- |
| `npm audit --audit-level=high` (frontend and backend) | Known vulnerable dependencies | 0 high or critical. Three high advisories from the initial T09 audit were fixed. One moderate `i18next` advisory is accepted with a rationale |
| Gitleaks (full history, redacted) | Committed secrets | No leaks found |
| API security suite (3 tests) | Authentication bypass, SQL injection (8 payloads), XSS, oversized bodies, error-message leakage | Passed |
| PDF residue check | No temporary PDF files remain after success or rejection | Passed |
| Ownership and quota suite (40 tests on PostgreSQL) | Cross-account access, RLS, per-account AI quotas | Passed |

### 6.4 Penetration testing

Penetration testing combined three layers:

1. **OWASP ZAP 2.17.0 against the full stack in Docker** (2026-11-26). The stack was a PostgreSQL 18 database with the real migrations, the real Express API, and the production frontend served by `vite preview`, as on staging. ZAP ran a passive scan of the frontend and an authenticated active scan of all 29 API operations. [Reports and handling](non-func-tests/zap-2026-11-26/README.md).
2. **18 manual attacks with two synthetic accounts.** They covered forged and missing tokens, cross-account reads, writes and deletes, identity override, SQL-shaped IDs, oversized bodies, wrong content types, forged PDFs, AI quota abuse and CORS. The manual assessment of Railway staging, coordinated by Ege Timor, covered the same areas.
3. **Automated attack-class tests** on every PR. They encode each of these attacks as a regression test.

| Scan or check | High | Medium | Low | Result |
| --- | ---: | ---: | ---: | --- |
| ZAP active scan of the API (84 URLs, 119 rules incl. SQL injection, XSS, path traversal, RCE) | 0 | 0 | 0 | No vulnerability found |
| ZAP passive scan of the frontend, before fix | 0 | 2 | 5 | Missing CSP, anti-clickjacking and other browser security headers |
| ZAP passive scan of the frontend, after fix | 0 | 0 | 1 | Headers added in `vite.config.js`; COEP accepted with rationale |
| Manual attacks | | | | 18 of 18 blocked: 401 for bad tokens, the same 404 for foreign resources, 413/415/422 for bad input, 429 for quota abuse |

**How the findings were handled.** The scanner found missing headers on the static frontend. A strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, Permissions-Policy and cross-origin policies were added to the `vite preview` configuration. The production page was checked in Chromium for CSP violations, and the scan was repeated. The repeat scan reported no Medium findings. The remaining Low item, Cross-Origin-Embedder-Policy, was accepted in writing. Healthora needs no cross-origin isolation, and `require-corp` could block the Firebase authentication frame.

![Figure 5a. ZAP frontend scan before the fix](figures/fig-05a-zap-frontend-before.png)

*Figure 5a. ZAP passive scan of the frontend before the fix: 2 Medium, 5 Low.*

![Figure 5b. ZAP frontend scan after the fix](figures/fig-05b-zap-frontend-after.png)

*Figure 5b. The same scan after the security-header fix: 0 Medium, 1 accepted Low.*

## 7. Static analysis with SonarQube

SonarQube Cloud analyzes `src`, `backend/src`, the coverage tooling and the GitHub workflows on every PR and push to `main`. The Quality Gate (Sonar way, new code) fails the `sonarqube` check if coverage on new code is below 80%, duplication is above 3% or the security rating is below A. Full results and mitigation: [SONARQUBE_RESULTS.md](quality/SONARQUBE_RESULTS.md). Raw gate results: [sonarcloud-results-2026-11-26.md](quality/sonarcloud-results-2026-11-26.md).

**Result on `main` at `b3811d9`: Quality Gate passed.** Security rating A, 0 security hotspots, 87.5% coverage on new code, 0.6% duplication.

![Figure 7. SonarQube Cloud dashboard for main](figures/fig-07-sonarcloud-dashboard.png)

*Figure 7. SonarQube Cloud overview of `main`: Quality Gate passed and security rating A. The tiles show the overall code (84.1% coverage, 3.9% duplication, 9 open issues). The Quality Gate itself evaluates new code (87.5% coverage, 0.6% duplication).*

| Date | Main analysis | Failing conditions |
| --- | --- | --- |
| 2026-11-22 | First analysis (`627d37d`) | Coverage 44.2%, duplication 4.0%, security C |
| 2026-11-23 | `733e5a5` | Coverage 78.0%, security C |
| 2026-11-25 | `246cb69` | Security C |
| 2026-11-26 | `b3811d9` (after PR #114) | **None. Gate passed** |

**Issues handled:**

- **Six Medium security issues** (former hotspots) caused the C rating:
  - three `npm ci` steps without `--ignore-scripts`;
  - `npx` installing packages on demand without an exact version (two rules);
  - a hard-coded-password false positive on the Firebase error code `auth/wrong-password`.

  The workflows now install with `--ignore-scripts` and run the lockfile-pinned Playwright binary. The error mapping was restructured, without suppressing the rule, and pinned by a characterization test (PR #114).
- **Three exported mutable `let` bindings** in the Firebase client (Maintainability: High). Initialization now runs inside a function whose result is exported as `const` bindings. New tests cover the successful, missing-config and failure paths.
- **Four `NaN` usages** were replaced by `Number.NaN`.
- The nine remaining new-code issues do not affect the gate and are handled during routine cleanup.

## 8. Important tests, results and interpretation

This section highlights the tests that carry the most weight for correctness, data safety and user experience. It explains what each result means for the system.

### 8.1 Two-account data isolation (NFR-02, FR-03, FR-30)

- **Tests.** [`schema.test.js`](../../backend/test/integration/schema.test.js) "authenticated SQL reads see the correct user, plan, check-in and message rows for both identities". [`app-contract.test.js`](../../backend/test/app-contract.test.js) "every account-bound route returns the same 404 for a verified UID without an account". IDOR checks in [`plans.js`](../../backend/integration-tests/plans.js), [`chat.js`](../../backend/integration-tests/chat.js) and [`profile-weights.js`](../../backend/integration-tests/profile-weights.js).
- **Result.** Passed. Each identity sees only its own rows in PostgreSQL. A foreign plan or conversation returns the same 404 as a missing one.
- **Interpretation.** Isolation is enforced twice: once in the repositories, which scope every query to the verified `app_users.id`, and once in PostgreSQL row-level security. A defect in one layer does not expose another user's health data. The identical 404 also prevents an attacker from learning which IDs exist. The route-matrix test fails if a new route is added without authentication, so the rule cannot be forgotten.

### 8.2 Atomic plan save and rollback (FR-15, FR-30)

- **Tests.** `schema.test.js` "a failed commit of an incomplete plan rolls back its account, plan, day, and meal". `plans.js` "G09 saves and activates owned plans transactionally". G31 concurrent duplicate save ([verification](../testing/G31_BACKEND_VERIFICATION.md)).
- **Result.** Passed. After a failed commit, PostgreSQL holds zero rows from the transaction. Two concurrent submissions with the same `clientRequestId` returned 200 and 201 with the same saved plan.
- **Interpretation.** A user can never end up with a half-saved 21-day plan, and a double click or network retry never creates two plans. Both outcomes rely on real database constraints and transactions, not on frontend checks.

### 8.3 21-day cyclic calendar boundaries (FR-16, FR-18, FT-07)

- **Tests.** `plans.js` "G13 reads owned calendar history and repeats the original days without generating or storing new ones". `dashboard.test.js` (SQL) "G23 composes a full plan day … across Istanbul midnight on day 22". [`tests/e2e/account.spec.js`](../../tests/e2e/account.spec.js) "calendar reads the saved plan on its 22nd day…".
- **Result.** Passed. Days 21, 22 and 43 resolve to plan days 21, 1 and 1. An archived plan's dates and answers stay visible after a replacement is activated.
- **Interpretation.** The `% 21` mapping has no off-by-one error at the cycle boundary, and dates are calculated in `Europe/Istanbul` rather than UTC. A user near midnight sees the correct day's meals. History is never rewritten when a plan changes.

### 8.4 Check-in and plan activation race (FR-13, FR-17)

- **Tests.** [`check-ins.test.js`](../../backend/test/integration/check-ins.test.js) (SQL) "G16 serializes a check-in racing activation with … first" (both lock orders), "G21 rejects stale plan and Istanbul date preconditions without writing a check-in".
- **Result.** Passed. Concurrent check-in and activation are serialized in both orders. A stale precondition returns 409 and writes nothing.
- **Interpretation.** Two browser tabs, or a slow network, cannot record a check-in against the wrong plan or lose an answer. These are the hardest bugs to find manually. The tests reproduce them deterministically with real database locks.

### 8.5 Transient PDF handling (FR-19 to FR-22, NFR-03)

- **Tests.** [`pdf-insights.test.js`](../../backend/test/pdf-insights.test.js) "PDF uploads leave the process temporary directory empty after success and rejection". [`pdf-insights.js`](../../backend/integration-tests/pdf-insights.js) "G27 a PDF attached to an owned chat message reaches only that reply and is never stored". [`pdf-reader.test.js`](../../backend/test/pdf-reader.test.js) "only recognised tests leave the worker, and only masked rows reach AI row matching".
- **Result.** Passed. No file remains after valid, corrupt or oversized uploads. Only the interpretation text is stored. Personal rows are dropped and digits are masked before any AI call.
- **Interpretation.** The privacy promise that blood-test PDFs are never stored is verified, not just stated. These tests also caught a serious AI-introduced defect: in [PR #109](https://github.com/musainanc/Healthora/pull/109#issuecomment-7158408570), a reviewer used a synthetic PDF to show that a lab value written out in words could still reach chat history. The fix renders lab replies on the server from validated data, and the regression test keeps it fixed.

### 8.6 AI failure handling (FR-28, NFR-04)

- **Tests.** [`gemini-chat.test.js`](../../backend/test/gemini-chat.test.js) "provider failures and unusable structured replies expose only a generic 502", "a provider request shares the same deadline and receives cancellation". `chat.js` (SQL) "timed-out and unusable replies leave safe failed messages". [`AssistantChat.test.jsx`](../../src/components/AssistantChat.test.jsx) (16 tests). [`tests/e2e/chat.spec.js`](../../tests/e2e/chat.spec.js).
- **Result.** Passed. An upstream 503 returns 502 and a timeout returns 504 `AI_TIMEOUT`. A failed assistant turn is stored, the conversation stays visible, and a retry with the same request ID creates no duplicate messages.
- **Interpretation.** A Gemini outage degrades only the assistant. The rest of the app stays responsive and no history is lost or duplicated. Error responses never include provider details or health data.

### 8.7 Authentication before any work (FR-03, NFR-02)

- **Tests.** `app-contract.test.js` "the route matrix covers each registered API handler", "every protected v1 route authenticates before parsing a body or querying PostgreSQL". [`auth.test.js`](../../backend/test/auth.test.js) "invalid and expired Firebase tokens receive the same safe 401 response and bypass SQL".
- **Result.** Passed for every registered route.
- **Interpretation.** An unauthenticated request cannot reach the JSON parser, the database or the AI provider. This limits both data exposure and denial-of-wallet attacks on paid AI endpoints.

### 8.8 End-to-end user journeys (FT-01 to FT-09)

- **Tests.** 25 Playwright tests in [`tests/e2e/`](../../tests/e2e/). They cover sign-up and onboarding, profile persistence across reloads, navigation and browser history across accounts, the dashboard snapshot after a check-in, plan review, revision, save and activation, calendar check-ins, chat with retry, and PDF upload.
- **Result.** 25/25 passed in 1.2 minutes on Chromium.
- **Interpretation.** These tests run the real React app against the real Express API and PostgreSQL. A pass means the frontend, the API contract and the database agree on every main use case. Unit tests alone cannot show this.

### 8.9 Performance and quality gates

- **k6 dashboard p95 of 201 ms (NFR-01).** This is the heaviest read and stays within the 300 ms budget. The earlier failure in a distant region shows that the threshold detects real problems.
- **Lighthouse 100/92/100.** The production build loads fast on a simulated mobile device. The 92 accessibility score points to one specific fix, color contrast.
- **SonarQube Quality Gate passed.** No open security hotspots, an A security rating and 87.5% coverage on new code. Static analysis confirms the code quality that the tests verify dynamically.

### 8.10 Penetration test (NFR-02, NFR-03)

- **Tests.** OWASP ZAP passive and authenticated active scans, and 18 manual attack requests with two synthetic accounts ([results](non-func-tests/zap-2026-11-26/README.md)).
- **Result.** The API raised no alert in 119 active rules. All 18 manual attacks were blocked. The frontend's 2 Medium header findings were fixed and verified.
- **Interpretation.** The defenses the unit and SQL tests assert also hold in a running system under a real attack tool. The only weakness found was configuration (browser headers), not application logic. It was closed with a measurable before-and-after result.

## 9. Test design techniques

Test cases were derived with standard design techniques, not only from happy paths.

| Technique | How it was applied | Examples |
| --- | --- | --- |
| Boundary value analysis | Test exactly at, just below and just above each limit | BMI category boundaries (18.5, 25, 30); the 18-year BMR threshold at Istanbul midnight; a February 29 birthday in a non-leap year; cycle days 21, 22 and 43; Istanbul midnight for check-ins; 2 MiB plan body; 5 MB PDF; weight precision of two decimals and range of three digits |
| Equivalence partitioning | One representative per class of input | Missing, malformed, invalid and expired tokens; Turkish and dot decimal separators; valid and SQL-shaped IDs; PDF, fake-signature, encrypted and oversized files |
| State transition testing | Every allowed and forbidden transition of a stateful entity | Plan `saved → active → archived`, with replacement on the next Istanbul day; check-in `unanswered → Yes → No`; chat turn `pending → failed → retried`; session `signed out → signed in → signed out → Back` |
| Decision tables | Combinations of conditions that select an outcome | Provider outcome → `502` / `504` / safe decline; check-in plus activation order → effective date; goal direction plus measurement → progress |
| Concurrency and race testing | Run two operations in both orders against real locks | Check-in racing activation; concurrent duplicate plan saves; duplicate chat turns |
| Negative and error-guessing tests | Inputs an attacker or a broken client would send | Caller-supplied `userId`, injection and markup payloads, malformed JSON, wrong media types, CORS from a foreign origin |
| Characterization tests | Pin current behavior before a refactor | Firebase error-code mapping (14 cases) and Firebase initialization (3 cases) before the SonarQube fixes |

## 10. Test-driven development and regression evidence

- **Red-green cycle (G15, [PR #86](https://github.com/musainanc/Healthora/pull/86)).** A unit test and a PostgreSQL regression test for a Turkish calorie-needs question were committed before the fix. Both failed for the expected reason, a missing calorie estimate ([red commit](https://github.com/musainanc/Healthora/commit/a5e86843c95894e1d49680a57527f2a8f8377d88)). After the fix, the same tests passed ([green commit](https://github.com/musainanc/Healthora/commit/739c44d17238c13dbd5f9757843bf460c06d88c4)) together with the [application CI](https://github.com/musainanc/Healthora/actions/runs/45040139084) and [SQL CI](https://github.com/musainanc/Healthora/actions/runs/45040139113).
- **Proving that CI can fail (T02).** A deliberately failing assertion made the `frontend-checks` job fail ([run](https://github.com/musainanc/Healthora/actions/runs/44935917135)). Removing it made the job pass again.
- **Characterization tests before refactoring.** The SonarQube fixes in section 7 were preceded by tests that pinned the existing behavior: 14 cases for the Firebase error mapping and 3 for Firebase initialization. They passed on the old code and on the refactored code.
- **Regression tests for every reviewed defect.** Defects found in review, such as the PDF privacy issue in #109, are fixed together with a test that reproduces them.

## 11. Defects found and finding management

### 11.1 Defects found by testing

| # | Defect | Found by | Severity | Fix | Verified by |
| --- | --- | --- | --- | --- | --- |
| D1 | A personal Turkish calorie-needs question received no calorie estimate | Failing unit and SQL tests written first (G15) | Medium | [PR #86](https://github.com/musainanc/Healthora/pull/86) | The same tests passing, plus CI |
| D2 | A lab value written out in words could reach chat history from a PDF | Reviewer reproduction with a synthetic PDF | High (privacy) | Lab replies rendered on the server from validated data, [PR #109](https://github.com/musainanc/Healthora/pull/109) | New regression test, final PR checks |
| D3 | Three high-severity dependency advisories (`@grpc/grpc-js`, `re2js`, PDF.js) | `npm audit` in T09 | High | Override and upgrades, [PR #112](https://github.com/musainanc/Healthora/pull/112) | Audit at 0 high; PDF and SQL suites |
| D4 | Dashboard p95 of 1.5–1.7 s on staging | k6 threshold breach | High (NFR-01) | Backend moved from Virginia to Amsterdam, next to the database | k6 re-run, 201 ms p95 |
| D5 | CI installed packages with lifecycle scripts and ran `npx` without a pinned version | SonarQube security rating C | Medium | `--ignore-scripts` and the lockfile Playwright binary, [PR #114](https://github.com/musainanc/Healthora/pull/114) | Quality Gate passed on `main` |
| D6 | Exported mutable Firebase bindings; global `NaN` | SonarQube | Maintainability High / Medium | `const` exports via an initializer function; `Number.NaN` | Characterization tests; re-analysis |
| D7 | Frontend served without CSP and anti-clickjacking headers | OWASP ZAP | Medium | Security headers in `vite.config.js` | ZAP re-scan: 0 Medium |
| D8 | New-code coverage 44.2% and duplication 4.0% on the first `main` analysis | SonarQube Quality Gate | Medium | Tests added in feature PRs | Coverage 87.5%, duplication 0.6% |

### 11.2 Finding management

| Source | How findings are raised | Handling |
| --- | --- | --- |
| Failing CI test | Red check on the PR or `main` commit | Fixed in the same PR before merge. A rerun is accepted only after the cause of a flaky failure is understood |
| SonarQube | Quality Gate condition or new issue | High severity blocks merge. Fixed with a characterization or regression test. False positives are resolved in code, not suppressed |
| `npm audit` | High or critical advisory fails the job | Upgrade or override, then re-run the affected suites. A moderate advisory may be accepted with a written rationale |
| Gitleaks | Any leak fails the job | Rotate the credential, remove it from history, add an ignore rule |
| Penetration testing and ZAP | Assessment notes and scan counts | Triaged by severity. Critical or high blocks release. Each confirmed issue gets an automated regression test |
| Code review | PR review comments | Follow-up commits in the same PR, verified by an independent reviewer (for example [#109](https://github.com/musainanc/Healthora/pull/109), [#112](https://github.com/musainanc/Healthora/pull/112)) |

The [release quality gate](../testing/RELEASE_CHECKLIST.md) blocks production approval if any critical or high security finding, cross-account access or transaction violation is open. The release reviewer verifies the CI results for the exact 40-character candidate SHA.

## 12. Limitations and future work

- **Capacity.** The k6 test is a paced five-user baseline. A separate stress test is needed to find maximum throughput.
- **Signed-in Lighthouse audits.** Lighthouse currently audits the signed-out welcome page. Authenticated dashboard, calendar and progress audits are planned with a synthetic staging session.
- **Integration coverage in LCOV.** Coverage from SQL, browser and E2E tests is not merged into the LCOV reports, so reported coverage is lower than the code actually exercised.
- **Moderate `i18next` advisory.** Accepted until a compatible major upgrade has been tested with the localization suite.
- **Accessibility.** The color-contrast finding on the welcome page is a design follow-up. A formal WCAG conformance audit is outside the course scope.

## 13. Artifact index and how to reproduce

| Artifact | Location |
| --- | --- |
| Traceability matrix and requirements coverage | [`docs/tests/coverage/TRACEABILITY_MATRIX.md`](coverage/TRACEABILITY_MATRIX.md) |
| Code coverage report and raw CI summaries | [`docs/tests/coverage/CODE_COVERAGE.md`](coverage/CODE_COVERAGE.md), [`docs/tests/coverage/ci-b3811d9/`](coverage/ci-b3811d9/) |
| Non-functional test results | [`docs/tests/non-func-tests/NON_FUNCTIONAL_TESTS.md`](non-func-tests/NON_FUNCTIONAL_TESTS.md), [`docs/tests/non-func-tests/lighthouse-b3811d9/`](non-func-tests/lighthouse-b3811d9/), [`docs/tests/non-func-tests/k6-staging-2026-11-23.md`](non-func-tests/k6-staging-2026-11-23.md) |
| Penetration test reports (ZAP and manual) | [`docs/tests/non-func-tests/zap-2026-11-26/`](non-func-tests/zap-2026-11-26/README.md) |
| SonarQube results and mitigation | [`docs/tests/quality/SONARQUBE_RESULTS.md`](quality/SONARQUBE_RESULTS.md), [`docs/tests/quality/sonarcloud-results-2026-11-26.md`](quality/sonarcloud-results-2026-11-26.md) |
| Test plan and CI procedure | [`docs/testing/TEST_PLAN.md`](../testing/TEST_PLAN.md) |
| Task-level reports | [SQL integration](../testing/TEST_DATABASE.md) · [E2E](../testing/E2E.md) · [SonarQube setup](../testing/SONARQUBE.md) · [performance](../testing/PERFORMANCE_BASELINE.md) · [Lighthouse](../testing/LIGHTHOUSE_BASELINE.md) · [security](../testing/SECURITY_REPORT.md) · [backend verification](../testing/G31_BACKEND_VERIFICATION.md) · [release gate](../testing/RELEASE_CHECKLIST.md) |

Commands, run from the repository root with Node.js 22 or later:

```sh
npm ci --ignore-scripts && npm ci --ignore-scripts --prefix backend

npm run lint                          # static lint
npm test                              # frontend unit, component, i18n and bundle tests
npm run build                         # production build
npm test --prefix backend             # backend unit and contract tests
npm --prefix backend run test:security
npm run test:dashboard:browser        # Playwright browser tests
npm run test:requirements             # requirement ID consistency

# With a disposable PostgreSQL 18 (see docs/testing/TEST_DATABASE.md and E2E.md)
npm run test:integration:setup --prefix backend && npm run test:integration --prefix backend
npm run test:e2e

npm run test:lighthouse               # Lighthouse CI (needs Chrome)
PERF_SMOKE=1 node tests/performance/local.mjs   # k6 local smoke (needs k6 1.5.0)
```

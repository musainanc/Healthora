# Healthora — Software Testing Report

| | |
| --- | --- |
| Project | Healthora, a health and nutrition web application (CMPE 331) |
| Repository | [musainanc/Healthora](https://github.com/musainanc/Healthora) |
| Tested revision | `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) (2026-11-29), plus the test and quality changes of this PR, which ran in its own checks |
| Report date | 2026-11-29 |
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
12. [Verification scope and accepted findings](#12-verification-scope-and-accepted-findings)
13. [Artifact index and how to reproduce](#13-artifact-index-and-how-to-reproduce)

## 1. Summary

Healthora is tested at seven levels: frontend unit and component tests, backend unit and contract tests, integration tests against a real PostgreSQL database, browser tests, full end-to-end tests, non-functional tests (performance, accessibility, security, penetration), and static analysis. All automated suites run in GitHub Actions on pull requests to `main` and on every push to `main`.

**Results at `c7616ac`.** All suites passed:

| Suite | Tests | Result | Evidence |
| --- | ---: | --- | --- |
| Frontend unit and component (Vitest) | 148 | Passed | [Healthora CI](https://github.com/musainanc/Healthora/actions/runs/46246224970) |
| Frontend `node:test` (calendar, goals, navigation, i18n, production bundle) | 21 | Passed | same run |
| Backend unit and API contract | 226 | Passed | same run |
| Browser end-to-end (React + Express + PostgreSQL, Chromium) | 25 | Passed | same run |
| PostgreSQL integration (real migrations, RLS, transactions) | 43 | Passed | [Backend SQL integration](https://github.com/musainanc/Healthora/actions/runs/46246224941) |
| Dashboard and onboarding browser tests | 13 | Passed | [Dashboard browser checks](https://github.com/musainanc/Healthora/actions/runs/46246224937) |
| API security boundary, PDF residue, ownership and quotas | 3 + 1 + 43 | Passed | [Security checks](https://github.com/musainanc/Healthora/actions/runs/46246224939) |
| Dependency audit (frontend, backend) | — | 0 high or critical | same run |
| Secret scan (Gitleaks, full history) | 387 commits | No leaks found | same run |
| Lighthouse CI (3 mobile runs) | — | Performance 100, Accessibility 100, Best Practices 100 | [Lighthouse CI](https://github.com/musainanc/Healthora/actions/runs/46246224952) |
| SonarQube Cloud Quality Gate | — | Passed with **0 issues** on `main` at `86d77e6`, after [PR #122](https://github.com/musainanc/Healthora/pull/122) resolved the 22 Medium-or-lower issues reported at `c7616ac`. Overall code: 0 security issues, rating A, 86.0% coverage, 2.6% duplication | [SonarQube at `c7616ac`](https://github.com/musainanc/Healthora/actions/runs/46246224940), [check at `86d77e6`](https://github.com/musainanc/Healthora/runs/141326582057) |
| Coverage generator self-tests | 3 | Passed | same run |
| k6 performance baseline on Railway staging (2026-11-29, deployed `af1df8f`) | 4 endpoints | All p95 under 300 ms, 0% errors | [Backend performance baseline](https://github.com/musainanc/Healthora/actions/runs/46253513535) |
| k6 ramp to 50 users on the local stack (2026-11-29) | 4 endpoints | No latency growth, 0% errors | [results](non-func-tests/k6-local-ramp-2026-11-29.md) |
| OWASP ZAP penetration test of the local stack (2026-11-26) and 18 manual attacks | 92 URLs, 18 requests | 0 High, 0 Medium after fix; 18/18 attacks blocked | [ZAP results](non-func-tests/zap-2026-11-26/README.md) |
| Staging security checks (2026-11-29): CSP in signed-in flows, ZAP passive scans, 17 manual attacks | 2 accounts, 21 steps | 0 CSP violations; 0 High or Medium; HSTS Low fixed; 17/17 attacks blocked | [Staging results](non-func-tests/zap-staging-2026-11-29/README.md) |

![Figure 1. All CI checks of main at c7616ac](figures/fig-01-github-checks.png)

*Figure 1. Every check of `main` at `c7616ac`, generated from the GitHub Checks API. The staging ZAP job runs only on schedule or dispatch (section 6.4).*

All CI numbers in this report come from the runs for `c7616ac`. The ZAP test of the local stack (2026-11-26), and the k6 staging baseline, the k6 ramp and the staging security checks (2026-11-29) were run separately and carry their own dates and revisions.

**Changes after `c7616ac`.**

- [PR #122](https://github.com/musainanc/Healthora/pull/122) resolved the 22 SonarQube issues reported on `main` at `c7616ac` and added 8 tests: 6 Vitest (Firebase initialization, credential checks) and 2 backend unit tests (citation and lab-table characterization). `main` at `86d77e6` reports 0 SonarQube issues.
- This PR runs the end-to-end suite on the production build under the Content-Security-Policy and adds 1 end-to-end test for the security headers. It also adds a k6 ramp profile, adds the HSTS header found missing on staging, and makes the scheduled staging ZAP job usable.

With both changes, the totals are 154 Vitest, 228 backend and 26 end-to-end tests. They passed locally and in the PR checks.

**Key figures.**

- **482** automated test cases at `c7616ac` (491 with #122 and this PR), 0 failing and 0 skipped.
- **Requirements coverage, per requirement type:** functional requirements 34 of 34, business rules 12 of 12, non-functional requirements 9 of 9, each linked to passing tests. Use cases and acceptance scenarios group these requirements and are reported only as a cross-check (section 4).
- **Code coverage**: 87.75% of lines and 81.05% of branches across frontend and backend. Frontend lines rose from 50.21% to 86.96% and backend lines from 64.83% to 88.29% during the project.
- **Performance**: the heaviest endpoint (dashboard) has a p95 of 237 ms on staging at the current revision, against a 300 ms requirement. On the local stack its p95 stayed at 7 ms up to 50 concurrent users.
- **Quality**: the SonarQube Quality Gate on `main` passes with **0 open issues** at `86d77e6`. The 22 issues reported at `c7616ac` were all resolved by [PR #122](https://github.com/musainanc/Healthora/pull/122). None of them was a Blocker or had a High reliability or security impact; three had a High maintainability impact. Overall duplication is 2.6%, below the 3% limit.
- **Security**: ZAP found no vulnerability in the API, locally or on staging. The frontend's missing security headers, including HSTS found only on staging, were fixed and verified by re-scans. The signed-in screens run under the policy without a violation, both in the 26 end-to-end journeys and on staging with real Firebase sign-in.

![Figure 2. Requirements covered by passing tests](figures/fig-02-requirements-coverage.png)

*Figure 2. Requirements covered by passing tests, one bar per requirement type.*

## 2. Scope and test basis

### 2.1 What is tested

Healthora supports Firebase-authenticated accounts, health profiles, BMI and BMR estimates, weight goals and history, a persistent user-approved 21-day meal plan with a cyclic calendar and daily Yes/No check-ins, an AI wellness assistant (Gemini), and transient blood-test PDF interpretation. The system has three parts:

- **Frontend:** React 19 and Vite 8 (`src/`).
- **Backend:** Node.js and Express REST API under `/api/v1` (`backend/`).
- **Database:** PostgreSQL on Supabase with a nine-table schema and row-level security (`database/migrations/`).

Every requirement in the Requirement Specification Report is in scope: FR-01 to FR-34, BR-01 to BR-12 and NFR-01 to NFR-09. The functional acceptance scenarios FT-01 to FT-09 correspond to user stories US-01 to US-09 and use cases UC-01 to UC-09. NFT-01 to NFT-04 are the non-functional acceptance scenarios.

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

All ten issues are closed. Feature tasks G01–G31 added the tests for their own behavior. G29 ([#106](https://github.com/musainanc/Healthora/pull/106)) and G31 ([#111](https://github.com/musainanc/Healthora/pull/111)) verified the unified API contract and the backend edge cases. Later feature PRs, up to [#121](https://github.com/musainanc/Healthora/pull/121) (lab report interpretation and body-weight macro targets), brought their own tests, which are included in the numbers above.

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
| End-to-end | Real React production build under the production CSP, real Express API, real PostgreSQL | Playwright, Chromium, `vite preview` | `tests/e2e/` |
| Performance | API latency under a paced load and a ramp; frontend load performance | k6 1.5.0, Lighthouse CI | `tests/performance/`, `tests/lighthouse/` |
| Static analysis | Bugs, vulnerabilities, code smells, coverage, duplication | SonarQube Cloud | `.github/workflows/sonarqube.yml` |
| Supply chain and secrets | Vulnerable dependencies, leaked credentials | `npm audit`, Gitleaks | `.github/workflows/security.yml` |

### 3.2 Continuous integration

![Figure 3. Continuous integration pipeline](figures/fig-03-ci-pipeline.png)

*Figure 3. Checks that run on pull requests to `main` and on every push to `main`.*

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

Each unit test module targets one feature area, which corresponds to a section of the Requirement Specification Report. The full requirement-by-requirement mapping, with the exact test titles, is in the **[traceability matrix](coverage/TRACEABILITY_MATRIX.md)**. Every quoted title was checked against the source files of this branch.

| Requirement area | Requirements | Main unit test modules | Other levels |
| --- | --- | --- | --- |
| Accounts and authentication | FR-01 to FR-03 | `src/App.test.jsx` (TC-01 to TC-12), `src/services/apiClient.test.js`, `src/services/authMessages.test.js`, `src/services/credentialFormat.test.js`, `backend/test/auth.test.js`, `backend/test/app-contract.test.js` | SQL, E2E, SEC |
| Health profile | FR-04, FR-05 | `backend/test/profile-weights.test.js`, `src/services/accountProfile.test.js`, `src/components/auth/AccountSession.test.jsx`, `src/components/AccountDashboard.test.jsx` | SQL, browser |
| Metrics and goals | FR-06 to FR-10 | `backend/test/health-metrics.test.js`, `backend/test/progress.test.js`, `tests/dashboardGoals.test.js`, `tests/dashboardNavigation.test.js` | SQL |
| Weight history and check-ins | FR-11 to FR-13 | `backend/test/check-ins.test.js`, `tests/calendar.test.js`, `src/components/Dashboard.test.jsx` | SQL, E2E |
| 21-day plans and calendar | FR-14 to FR-18 | `backend/test/plan-proposals.test.js`, `backend/test/plans.test.js`, `backend/test/plan-lifecycle.test.js`, `backend/test/plan-rename.test.js`, `backend/test/nutrition-targets.test.js`, `backend/test/plan-nutrition-accuracy.test.js`, `backend/test/calendar.test.js`, `backend/test/ai-reliability.test.js`, `src/components/NutritionPlans.test.jsx` | SQL, E2E |
| Blood-test PDF | FR-19 to FR-22 | `backend/test/pdf-insights.test.js` (14), `backend/test/pdf-reader.test.js` (18), `backend/test/lab-food-options.test.js`, `src/components/AssistantChatPdf.test.jsx` | SQL, E2E, SEC |
| AI assistant | FR-23 to FR-29 | `backend/test/gemini-chat.test.js`, `backend/test/gemini-models.test.js`, `backend/test/chat-context.test.js`, `backend/test/g28-safety.test.js`, `backend/test/ai-rate-limit.test.js`, `src/components/AssistantChat.test.jsx` (18) | SQL, E2E |
| Platform | FR-30 to FR-34 | `backend/test/server.test.js`, `tests/productionBundle.test.js`, `src/hooks/useApiRequest.test.js`, `src/services/viewSession.test.js` | SQL, E2E |

Several tests carry their requirement or task ID in the title. Examples are the login cases TC-01 to TC-12, "FT-01 client: …" in `tests/functional.test.js`, and the G and H task IDs in the SQL suites. The Python validator ([`tests/validate_requirements.py`](../../tests/validate_requirements.py), `npm run test:requirements`) checks that requirement IDs, scenario links and fixtures stay consistent across the specification documents.

**Requirements coverage.** Each requirement type is reported on its own. The types are not added together, because use cases and acceptance scenarios describe the same requirements from the user's side and would count them twice.

| Requirement type | IDs | Covered / total | Coverage |
| --- | --- | ---: | ---: |
| Functional requirements | FR-01 to FR-34 | 34 / 34 | 100% |
| Business rules | BR-01 to BR-12 | 12 / 12 | 100% |
| Non-functional requirements | NFR-01 to NFR-09 | 9 / 9 | 100% |

As a cross-check, all nine use cases (through FT-01 to FT-09) and all four non-functional acceptance scenarios (NFT-01 to NFT-04) have passing executable evidence.

29 of the 34 functional requirements are verified at two or more test levels. The matrix also has the reverse view: a [test module index](coverage/TRACEABILITY_MATRIX.md#test-module-index) that lists all 71 test modules of this branch (68 on `main` at `c7616ac`, 2 added in PR #122 and 1 in this PR) with the requirements each one verifies and its result.

A requirement counts as covered when at least one passing automated test asserts its behavior. FR-34, NFR-08 and NFR-09 also rely on a documented procedure or review: the release backup and rollback steps for FR-34 and NFR-08, and a staging AI review for NFR-09.

## 5. Code coverage

Coverage is collected by the `coverage` job and imported into SonarQube Cloud as three LCOV reports. On the frontend, Vitest uses the V8 provider and c8 measures the `node:test` suites; the two are merged. On the backend, c8 runs with `--all`, so files the tests never load also count. The metrics are line, statement, branch and function coverage, plus SonarQube's coverage on new code. Details and per-file data: [CODE_COVERAGE.md](coverage/CODE_COVERAGE.md) and [`coverage/ci-c7616ac/`](coverage/ci-c7616ac/).

| Scope | Lines | Statements | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Frontend | 86.96% | 81.73% | 75.94% | 74.45% |
| Backend | 88.29% | 88.29% | 87.15% | 92.21% |
| **Combined** | **87.75%** | **85.31%** | **81.05%** | **79.81%** |
| SonarQube new code on `main` | 88.7% | | | |

**How to read these numbers.**

- The figures come from unit and component tests only. The 43 SQL integration tests, 25 end-to-end tests and 13 browser tests run in separate jobs, so the code they exercise is under-reported. The lowest-covered backend files are those integration tests target: the migration runner (0%), the connection pool (21%), the server bootstrap (32%) and the SQL repositories (41% and 63%).
- Core business logic has the highest coverage: health metrics, nutrition targets, plan proposals, check-ins, PDF reading, lab output and the Gemini adapter are each at 98–100% of lines.
- Coverage is enforced on new code: every PR must keep it at 80% or higher. This kept coverage rising as features were added (frontend +36.8 and backend +23.5 percentage points since T04).

## 6. Non-functional testing

Full methods and results: [NON_FUNCTIONAL_TESTS.md](non-func-tests/NON_FUNCTIONAL_TESTS.md).

### 6.1 Performance (k6)

**Staging baseline.** A k6 1.5.0 baseline measures the health, dashboard, calendar and progress endpoints with 5 virtual users for 30 seconds per phase, against a synthetic account with a full 21-day plan. Every response is checked for content, and each endpoint has its own p95 threshold. The latest run used the current revision ([2026-11-29 results](non-func-tests/k6-staging-2026-11-29.md)). The first run is kept for comparison.

| Endpoint | p95 on staging, 2026-11-29 (`af1df8f`) | p95 on staging, 2026-11-23 (`6c0a5f5`) | NFR-01 target | HTTP failures |
| --- | ---: | ---: | ---: | ---: |
| Health | 119.66 ms | 77.17 ms | 300 ms | 0% |
| Dashboard | 237.23 ms | 201.14 ms | 300 ms | 0% |
| Calendar | 136.67 ms | 92.56 ms | 300 ms | 0% |
| Progress | 138.93 ms | 99.40 ms | 300 ms | 0% |

All endpoints meet NFR-01 in both runs. The 2026-11-29 values are 36–44 ms higher. The cause was not isolated: the code changed between the revisions, and network conditions vary between runs. Two earlier staging runs with the backend in Virginia exceeded the dashboard threshold (about 1.5–1.7 s p95). Moving the backend to Amsterdam, close to the Frankfurt database, brought it to 201 ms with the same code.

**Ramp (stress) test on the local stack (2026-11-29).** The same harness ramped each phase to 10, 25 and 50 virtual users and held 50 users for 30 seconds, against the real Express app and PostgreSQL 18 on one workstation ([results](non-func-tests/k6-local-ramp-2026-11-29.md)).

| Endpoint | p95, 5 users (local baseline) | p95, up to 50 users | Requests in the ramp | HTTP failures |
| --- | ---: | ---: | ---: | ---: |
| Health | 1.01 ms | 0.50 ms | 3,545 | 0% |
| Dashboard | 9.28 ms | 7.01 ms | 3,513 | 0% |
| Calendar | 3.50 ms | 2.50 ms | 3,513 | 0% |
| Progress | 3.00 ms | 2.00 ms | 3,513 | 0% |

At ten times the baseline concurrency, about 81 authenticated requests per second, latency did not grow and no request failed. The ramp did not reach a saturation point, so it shows headroom, not the maximum throughput. The gap between local (2–9 ms) and staging (120–237 ms) results is network distance, not application time. The 50-user ramp ran on the local stack. Staging performance was measured in a separate baseline run.

### 6.2 Frontend performance and accessibility (Lighthouse CI)

Three simulated mobile runs on the production build of the redesigned welcome page scored **100 Performance, 100 Accessibility and 100 Best Practices** in every run. LCP was 0.8 s and CLS was 0. The color-contrast audit that kept accessibility at 92 on the old page no longer fails. Lighthouse audits cover the signed-out welcome page and five signed-in screens. Playwright verifies keyboard navigation, narrow viewports and accessible status messages on signed-in screens (FR-31, NFR-05).

![Figure 4. Lighthouse scores of the production welcome page](figures/fig-04-lighthouse-scores.png)

*Figure 4. Lighthouse scores of the production welcome page at `c7616ac`.*

![Figure 4b. Lighthouse performance gauge and final screenshot](figures/fig-04b-lighthouse-welcome-page.png)

*Figure 4b. Lighthouse's own final screenshot of the audited page, which is the redesigned welcome page.*

### 6.3 Security testing

| Test | What it checks | Result at `c7616ac` |
| --- | --- | --- |
| `npm audit --audit-level=high` (frontend and backend) | Known vulnerable dependencies | 0 high or critical. Three high advisories from the initial T09 audit were fixed. One moderate `i18next` advisory is accepted with a rationale |
| Gitleaks (full history, redacted) | Committed secrets | 387 commits scanned, no leaks found |
| API security suite (3 tests) | Authentication bypass, SQL injection (8 payloads), XSS, oversized bodies, error-message leakage | Passed |
| PDF residue check | No temporary PDF files remain after success or rejection | Passed |
| Ownership and quota suite (43 tests on PostgreSQL) | Cross-account access, RLS, per-account AI quotas | Passed |
| Security headers under real use (this PR) | The production CSP and headers served by `vite preview`; no CSP violation in any end-to-end journey | 26 of 26 passed locally, 0 violations |

### 6.4 Penetration testing

Penetration testing combined three layers:

1. **OWASP ZAP 2.17.0 against the full stack in Docker** (2026-11-26). The stack was a PostgreSQL 18 database with the real migrations, the real Express API with the E2E suite's synthetic token verifier, and the production frontend served by `vite preview`, as on staging. ZAP ran a passive scan of the frontend and an authenticated active scan of all 29 API operations. [Reports and handling](non-func-tests/zap-2026-11-26/README.md).
2. **18 manual attacks with two synthetic accounts** on the same local stack. They covered forged and missing tokens, cross-account reads, writes and deletes, identity override, SQL-shaped IDs, oversized bodies, wrong content types, forged PDFs, AI quota abuse and CORS. Raw outputs are in [`manual-checks.txt`](non-func-tests/zap-2026-11-26/manual-checks.txt).
3. **Automated attack-class tests** on every PR. They encode each of these attacks as a regression test.

| Scan or check | High | Medium | Low | Result |
| --- | ---: | ---: | ---: | --- |
| ZAP active scan of the API (84 URLs, 119 rules incl. SQL injection, XSS, path traversal, RCE) | 0 | 0 | 0 | No vulnerability found |
| ZAP passive scan of the frontend, before fix | 0 | 2 | 5 | Missing CSP, anti-clickjacking and other browser security headers |
| ZAP passive scan of the frontend, after fix | 0 | 0 | 1 | Headers added in `vite.config.js`; COEP accepted with rationale |
| Manual attacks | | | | 18 of 18 blocked: 401 for bad tokens, the same 404 for foreign resources, 413/415/422 for bad input, 429 for quota abuse |

**How the findings were handled.** The scanner found missing headers on the static frontend. A strict Content-Security-Policy, `X-Frame-Options: DENY`, `nosniff`, Permissions-Policy and cross-origin policies were added to the `vite preview` configuration, and the scan was repeated. The repeat scan reported no Medium findings. The remaining Low item, Cross-Origin-Embedder-Policy, was accepted in writing: Healthora needs no cross-origin isolation, and `require-corp` could block the Firebase authentication frame. To confirm that the signed-in screens work under the new policy, the end-to-end suite now runs on the production build under that policy and fails on any CSP violation. All 26 journeys passed without one.

**Staging checks (2026-11-29).** With `test_work` deployed on Railway staging, the checks were repeated against the real Firebase project and the staging database. Two new synthetic accounts were used. Musa İnanç approved the checks, also on behalf of Ege Timor. Results: [`zap-staging-2026-11-29/`](non-func-tests/zap-staging-2026-11-29/README.md).

| Check on staging | Result |
| --- | --- |
| Signed-in flows under the CSP: sign-up, onboarding, every screen, profile dialog, reload, logout, and a failed sign-in through Firebase | **0 CSP violations** |
| ZAP passive scan of the frontend | 0 High, 0 Medium. New Low: HSTS header missing; **fixed** and re-scanned. COEP Low accepted as before |
| ZAP passive scan of the API | Informational alerts only |
| Manual attacks with real Firebase tokens (PEN-01 to PEN-16, PEN-18) | All 17 staging checks passed using real Firebase tokens. Account B’s data was unchanged, and forged PDF uploads left no stored data. The AI quota check (PEN-17) passed on the local stack. |
| Scheduled `staging-passive-baseline` job | The `staging-passive-baseline` job reached staging and passed in GitHub Actions after the PR was merged. |

The HSTS finding shows why the staging scan mattered: the local stack ran on plain HTTP, where ZAP does not check HSTS.

**Why no authenticated active scan on staging.** An active scan sends attack payloads to every write endpoint, so on staging it would store injection and markup strings in the shared database used by the whole team. The evidence is therefore split by what each environment can safely show:

- **The active scan ran on the local stack.** It used the same application code, the real migrations and an authenticated account (section 4.2 of the [non-functional results](non-func-tests/NON_FUNCTIONAL_TESTS.md#42-owasp-zap-scan-of-the-full-stack-2026-11-26)).
- **The passive scan ran on staging.** It covered the deployed configuration: TLS, headers and the Railway proxy.
- **The manual attacks ran on staging with real Firebase tokens.** They covered authentication and authorization through the real identity provider, which the local run stubbed.

Together they cover the application logic, the deployed configuration and the real authentication path. The automated attack-class tests repeat the injection, IDOR and upload checks on every PR.

![Figure 5a. ZAP frontend scan before the fix](figures/fig-05a-zap-frontend-before.png)

*Figure 5a. ZAP passive scan of the frontend before the fix: 2 Medium, 5 Low.*

![Figure 5b. ZAP frontend scan after the fix](figures/fig-05b-zap-frontend-after.png)

*Figure 5b. The same scan after the security-header fix: 0 Medium, 1 accepted Low.*

## 7. Static analysis with SonarQube

SonarQube Cloud analyzes `src`, `backend/src`, the coverage tooling and the GitHub workflows on PRs and on every push to `main`. The Quality Gate (Sonar way) evaluates new code. It fails the `sonarqube` check if coverage on new code is below 80%, duplication on new code is above 3% or the security rating is below A. Full results and mitigation: [SONARQUBE_RESULTS.md](quality/SONARQUBE_RESULTS.md). Raw gate results: [sonarcloud-results-2026-11-29.md](quality/sonarcloud-results-2026-11-29.md).

**Result on `main` at [`86d77e6`](https://github.com/musainanc/Healthora/commit/86d77e6010e90c1c29992fa48e15630c49432148), after [PR #122](https://github.com/musainanc/Healthora/pull/122): Quality Gate passed with 0 issues.** 0 security hotspots, 88.8% coverage and 0.4% duplication on new code ([check run](https://github.com/musainanc/Healthora/runs/141326582057)). For the overall code, the dashboard shows 0 issues, 0 security issues, security rating A, 86.0% coverage and 2.6% duplication (Figure 7).

![Figure 7. SonarQube Cloud dashboard for main after PR #122](figures/fig-07-sonarcloud-dashboard.png)

*Figure 7. SonarQube Cloud project health dashboard for `main` after PR #122 (overall code): Quality Gate passed, 0 issues, 2.6% duplication, 86.0% coverage, security rating A and 0 security issues.*

![Figure 7b. SonarQube issues resolved by PR #122](figures/fig-07b-sonarqube-issues-resolved.png)

*Figure 7b. The 22 issues reported at `c7616ac`, by rule and impact before the fix. All are resolved; 0 remain open on `main`.*

| Date | Main analysis | Failing conditions |
| --- | --- | --- |
| 2026-11-22 | First analysis (`627d37d`) | Coverage 44.2%, duplication 4.0%, security C |
| 2026-11-23 | `733e5a5` | Coverage 78.0%, security C |
| 2026-11-25 | `246cb69` | Security C |
| 2026-11-26 | `b3811d9` (after PR #114) | **None. Gate passed** |
| 2026-11-29 | `c7616ac` (after PR #121) | **None. Gate passed**; 22 issues reported, later resolved by PR #122 |
| 2026-11-29 | `86d77e6` (after PR #122) | **None. Gate passed, 0 issues** |

**Issues reported at `c7616ac`, all resolved by PR #122.** No issue remains open. The 22 issues are listed one by one, with file, line, rule, impact and fix, in [SONARQUBE_RESULTS.md, section 4.1](quality/SONARQUBE_RESULTS.md#41-issues-found-at-c7616ac-and-resolved-in-pr-122). In summary:

| Rule | Resolved issues | Impact before the fix |
| --- | ---: | --- |
| Super-linear regular expression (S5852) | 9 | Reliability: Medium |
| Prefer `Number.NaN` | 4 | Reliability: Medium |
| Exported mutable `let` binding | 3 | **Maintainability: High** |
| Non-native interactive element | 2 | Reliability: Medium |
| Assertion outside a test case | 2 | Reliability: Medium |
| Floating promise | 1 | Reliability: Medium |
| Form label without accessible text | 1 | Reliability: Medium |

All 22 issues and their impacts were checked against the SonarQube Cloud issue list. No issue is a Blocker, and none has a High reliability or security impact. The three High maintainability issues were fixed first, with characterization tests. **[PR #122](https://github.com/musainanc/Healthora/pull/122) fixed all 22.** Its SonarQube analysis reported 0 new issues, and the post-merge analysis of `main` at `86d77e6` reports 0 open issues.

**Duplication.** Duplication is below 3% both on new code (0.4%) and on the overall code (2.6%, Figure 7). The 3.9% shown at `b3811d9` was the overall-code value, which the gate does not evaluate; it has since fallen to 2.6%. A local jscpd scan of the current production sources found 0.37% duplicated lines, mostly focus-trap code shared by two dialogs ([details](quality/SONARQUBE_RESULTS.md#21-duplication)).

**Earlier issues handled:**

- **Six Medium security issues** (former hotspots) caused the C rating:
  - three `npm ci` steps without `--ignore-scripts`;
  - `npx` installing packages on demand without an exact version (two rules);
  - a hard-coded-password false positive on the Firebase error code `auth/wrong-password`.

  The workflows now install with `--ignore-scripts` and run the lockfile-pinned Playwright binary. The error mapping was restructured, without suppressing the rule, and pinned by a characterization test (PR #114).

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

### 8.5 Transient PDF handling and lab interpretation (FR-19 to FR-22, NFR-03)

- **Tests.** [`pdf-insights.test.js`](../../backend/test/pdf-insights.test.js) "PDF uploads leave the process temporary directory empty after success and rejection". [`pdf-insights.js`](../../backend/integration-tests/pdf-insights.js) "G27 a PDF attached to an owned chat message reaches only that reply and is never stored". [`pdf-reader.test.js`](../../backend/test/pdf-reader.test.js) "the chat reader sends report rows without personal rows and reads the tested person", "only recognised tests leave the worker, and only masked rows reach AI row matching".
- **Result.** Passed. No file remains after valid, corrupt or oversized uploads. Rows with names, identity numbers, birth dates and contacts are dropped and long digit runs are redacted before the report rows reach the model. Only the assistant's interpretation is stored.
- **Interpretation.** The privacy promise that blood-test PDFs are never stored is verified, not just stated. Since the owner decision of 2026-11-28 ([PR #121](https://github.com/musainanc/Healthora/pull/121)), the stored interpretation may quote values and name the condition a pattern commonly points to, without a confirmed diagnosis. The plan hand-off still drops lab values. The earlier privacy defect found in [PR #109](https://github.com/musainanc/Healthora/pull/109#issuecomment-7158408570), where a value written out in words could reach chat history against the rules of that time, is listed as D2 in section 11.

### 8.6 AI failure handling (FR-28, NFR-04)

- **Tests.** [`gemini-chat.test.js`](../../backend/test/gemini-chat.test.js) "provider failures and unusable structured replies expose only a generic 502", "a provider request shares the same deadline and receives cancellation". `chat.js` (SQL) "timed-out and unusable replies leave safe failed messages". [`AssistantChat.test.jsx`](../../src/components/AssistantChat.test.jsx) (18 tests). [`tests/e2e/chat.spec.js`](../../tests/e2e/chat.spec.js).
- **Result.** Passed. An upstream 503 returns 502 and a timeout returns 504 `AI_TIMEOUT`. A failed assistant turn is stored, the conversation stays visible, and a retry with the same request ID creates no duplicate messages.
- **Interpretation.** A Gemini outage degrades only the assistant. The rest of the app stays responsive and no history is lost or duplicated. Error responses never include provider details or health data.

### 8.7 Authentication before any work (FR-03, NFR-02)

- **Tests.** `app-contract.test.js` "the route matrix covers each registered API handler", "every protected v1 route authenticates before parsing a body or querying PostgreSQL". [`auth.test.js`](../../backend/test/auth.test.js) "invalid and expired Firebase tokens receive the same safe 401 response and bypass SQL".
- **Result.** Passed for every registered route.
- **Interpretation.** An unauthenticated request cannot reach the JSON parser, the database or the AI provider. This limits both data exposure and denial-of-wallet attacks on paid AI endpoints.

### 8.8 End-to-end user journeys under the production CSP (FT-01 to FT-09, NFR-02)

- **Tests.** 25 Playwright tests in [`tests/e2e/`](../../tests/e2e/) at `c7616ac`, and 26 with this PR's [`security-headers.spec.js`](../../tests/e2e/security-headers.spec.js). They cover sign-up and onboarding, profile persistence across reloads, navigation and browser history across accounts, the dashboard snapshot after a check-in, plan review, save, activation and renaming, calendar check-ins, chat with retry, and PDF upload. With this PR, the suite runs on the production build served by `vite preview` and fails any test whose pages violate the Content-Security-Policy.
- **Result.** 25/25 passed in 1.0 minute on Chromium at `c7616ac`. With this PR, 26/26 passed locally with 0 CSP violations. A deliberate inline script in a temporary test was reported as a violation, which shows that the guard works.
- **Interpretation.** These tests run the real React app against the real Express API and PostgreSQL. A pass means the frontend, the API contract and the database agree on every main use case. Unit tests alone cannot show this. Running them under the production policy also shows that the security headers do not break any signed-in screen.

### 8.9 Performance and quality gates

- **k6 dashboard p95 of 237 ms on staging at the current revision (NFR-01).** This is the heaviest read and stays within the 300 ms budget. The earlier failure in a distant region shows that the threshold detects real problems. The local ramp to 50 users showed no latency growth.
- **Lighthouse 100/100/100.** The production build loads fast on a simulated mobile device, and the redesign removed the earlier color-contrast failure.
- **SonarQube Quality Gate passed.** No open security hotspots and 88.7% coverage on new code. The 22 remaining reliability and maintainability issues were fixed with characterization and long-input tests.

### 8.10 Penetration test (NFR-02, NFR-03)

- **Tests.** OWASP ZAP passive and authenticated active scans of the local stack, and 18 manual attack requests with two synthetic accounts ([results](non-func-tests/zap-2026-11-26/README.md)).
- **Result.** The API raised no alert in 119 active rules. All 18 manual attacks were blocked. The frontend's 2 Medium header findings were fixed and verified.
- **Interpretation.** The defenses the unit and SQL tests assert also hold in a running system under a real attack tool. The only weakness found was configuration (browser headers), not application logic. It was closed with a measurable before-and-after result. On staging, the passive scan, the manual attacks and the CSP check confirmed the same picture (section 6.4).

## 9. Test design techniques

Test cases were derived with standard design techniques, not only from happy paths.

| Technique | How it was applied | Examples |
| --- | --- | --- |
| Boundary value analysis | Test exactly at, just below and just above each limit | BMI category boundaries (18.5, 25, 30); the 18-year BMR threshold at Istanbul midnight; a February 29 birthday in a non-leap year; cycle days 21, 22 and 43; Istanbul midnight for check-ins; 2 MiB plan body; 5 MB PDF; weight precision of two decimals and range of three digits; the day before a birthday in the lab report subject |
| Equivalence partitioning | One representative per class of input | Missing, malformed, invalid and expired tokens; Turkish and dot decimal separators; valid and SQL-shaped IDs; PDF, fake-signature, encrypted and oversized files; citation separators (comma, `and`, `ve`, `&`, `et al.`) |
| State transition testing | Every allowed and forbidden transition of a stateful entity | Plan `saved → active → archived`, with replacement on the next Istanbul day; check-in `unanswered → Yes → No`; chat turn `pending → failed → retried`; session `signed out → signed in → signed out → Back` |
| Decision tables | Combinations of conditions that select an outcome | Provider outcome → `502` / `504` / safe decline; check-in plus activation order → effective date; goal direction plus measurement → progress; goal and activity → protein band |
| Concurrency and race testing | Run two operations in both orders against real locks | Check-in racing activation; concurrent duplicate plan saves; duplicate chat turns |
| Negative and error-guessing tests | Inputs an attacker or a broken client would send | Caller-supplied `userId`, injection and markup payloads, malformed JSON, wrong media types, CORS from a foreign origin, inline scripts under the CSP |
| Characterization and differential tests | Pin current behavior before a refactor | Firebase error-code mapping (14 cases) and Firebase initialization (3 cases); citation and credential checks against the previous patterns; 200,000 random rows through the old and new lab-table reader |
| Load and stress testing | Fixed concurrency, then a ramp | k6 baseline at 5 users; ramp to 50 users |

## 10. Test-driven development and regression evidence

- **Red-green cycle (G15, [PR #86](https://github.com/musainanc/Healthora/pull/86)).** A unit test and a PostgreSQL regression test for a Turkish calorie-needs question were committed before the fix. Both failed for the expected reason, a missing calorie estimate ([red commit](https://github.com/musainanc/Healthora/commit/a5e86843c95894e1d49680a57527f2a8f8377d88)). After the fix, the same tests passed ([green commit](https://github.com/musainanc/Healthora/commit/739c44d17238c13dbd5f9757843bf460c06d88c4)) together with the [application CI](https://github.com/musainanc/Healthora/actions/runs/45040139084) and [SQL CI](https://github.com/musainanc/Healthora/actions/runs/45040139113).
- **Proving that CI can fail (T02).** A deliberately failing assertion made the `frontend-checks` job fail ([run](https://github.com/musainanc/Healthora/actions/runs/44935917135)). Removing it made the job pass again.
- **Failing first for the regular-expression fixes (PR #122).** The new long-row test in `pdf-reader.test.js` was run against the old patterns: it did not finish within 300 seconds, which reproduces the super-linear backtracking SonarQube reported. On the new code the same test passes in under a second.
- **Proving the CSP guard can fail (this PR).** A temporary end-to-end test that inserted an inline script failed with "CSP violation: script-src-elem blocked inline". The real suite then passed with no violation.
- **Characterization tests before refactoring.** The SonarQube fixes in section 7 were preceded by tests that pinned the existing behavior. These include 14 cases for the Firebase error mapping, 3 for Firebase initialization, 15 citation forms, and 31 e-mail and password inputs compared with the previous patterns. They passed on the old code and on the refactored code.
- **Regression tests for every reviewed defect.** Defects found in review, such as the PDF privacy issue in #109, are fixed together with a test that reproduces them.

## 11. Defects found and finding management

### 11.1 Defects found by testing

| # | Defect | Found by | Severity | Fix | Verified by |
| --- | --- | --- | --- | --- | --- |
| D1 | A personal Turkish calorie-needs question received no calorie estimate | Failing unit and SQL tests written first (G15) | Medium | [PR #86](https://github.com/musainanc/Healthora/pull/86) | The same tests passing, plus CI |
| D2 | A lab value written out in words could reach chat history from a PDF, against the lab-output rules of that time | Reviewer reproduction with a synthetic PDF | High (privacy) | Lab replies rendered on the server from validated data, [PR #109](https://github.com/musainanc/Healthora/pull/109). Superseded on 2026-11-28 by the owner decision in [PR #121](https://github.com/musainanc/Healthora/pull/121), which lets the interpretation quote values but still drops personal rows | Regression test at the time; the personal-row tests in `pdf-reader.test.js` now |
| D3 | Three high-severity dependency advisories (`@grpc/grpc-js`, `re2js`, PDF.js) | `npm audit` in T09 | High | Override and upgrades, [PR #112](https://github.com/musainanc/Healthora/pull/112) | Audit at 0 high; PDF and SQL suites |
| D4 | Dashboard p95 of 1.5–1.7 s on staging | k6 threshold breach | High (NFR-01) | Backend moved from Virginia to Amsterdam, next to the database | k6 re-run, 201 ms p95 |
| D5 | CI installed packages with lifecycle scripts and ran `npx` without a pinned version | SonarQube security rating C | Medium | `--ignore-scripts` and the lockfile Playwright binary, [PR #114](https://github.com/musainanc/Healthora/pull/114) | Quality Gate passed on `main` |
| D6 | Exported mutable Firebase bindings; global `NaN` | SonarQube | Maintainability High / Medium | `const` exports via an initializer function; `Number.NaN` ([#122](https://github.com/musainanc/Healthora/pull/122)) | Characterization tests; SonarQube Cloud, 0 issues on `main` |
| D7 | Frontend served without CSP and anti-clickjacking headers | OWASP ZAP | Medium | Security headers in `vite.config.js` (this PR) | ZAP re-scan: 0 Medium; 26 E2E journeys under the CSP |
| D8 | New-code coverage 44.2% and duplication 4.0% on the first `main` analysis | SonarQube Quality Gate | Medium | Tests added in feature PRs | Coverage 88.7%, duplication 0.4% |
| D9 | Nine regular expressions with super-linear backtracking on PDF text, model output and form input | SonarQube (S5852) | Medium (reliability) | Linear rewrites ([#122](https://github.com/musainanc/Healthora/pull/122)) | Characterization tests; the long-row test fails on the old code and passes on the new |
| D10 | Dialog backdrops, an onboarding label, an unhandled promise and test assertions outside a test case | SonarQube | Medium (reliability) | Presentational backdrops, label structure, `void`, locator waits ([#122](https://github.com/musainanc/Healthora/pull/122)) | Lint, component and E2E suites; SonarQube Cloud, 0 issues on `main` |
| D11 | Frontend served without Strict-Transport-Security on staging | OWASP ZAP passive scan of staging | Low | `max-age=31536000` from `vite preview` (this PR) | Staging re-scan; E2E header test |
| D12 | The scheduled staging ZAP job never scanned: missing environment variable, then failures on informational notes | Review of PR #115 and the dispatched run | Medium (process) | Variable set; rules file that ignores only 10015 and 10049 (this PR) | The ZAP command exited with code 0 against staging, and the GitHub Actions job passed after the PR was merged. |

### 11.2 Finding management

| Source | How findings are raised | Handling |
| --- | --- | --- |
| Failing CI test | Red check on the PR or `main` commit | Fixed in the same PR before merge. A rerun is accepted only after the cause of a flaky failure is understood |
| SonarQube | Quality Gate condition or new issue | High severity blocks merge. Fixed with a characterization or regression test. False positives are resolved in code, not suppressed |
| `npm audit` | High or critical advisory fails the job | Upgrade or override, then re-run the affected suites. A moderate advisory may be accepted with a written rationale |
| Gitleaks | Any leak fails the job | Rotate the credential, remove it from history, add an ignore rule |
| Penetration testing and ZAP | Assessment notes and scan counts | Triaged by severity. Critical or high blocks release. Each confirmed issue gets an automated regression test. Raw results are stored with the report |
| Code review | PR review comments | Follow-up commits in the same PR, verified by an independent reviewer (for example [#109](https://github.com/musainanc/Healthora/pull/109), [#112](https://github.com/musainanc/Healthora/pull/112), and this PR) |

The [release quality gate](../testing/RELEASE_CHECKLIST.md) blocks production approval if any critical or high security finding, cross-account access or transaction violation is open. The release reviewer verifies the CI results for the exact 40-character candidate SHA.

## 12. Verification scope and accepted findings

- **Security test environments.** Staging verification covered passive ZAP scans, 17 manual security checks and signed-in CSP checks using real Firebase authentication. Authenticated active scanning and AI quota checks ran on the local stack. The staging sessions covered sign-in and sign-out. Token refresh and full AI and PDF flows were outside the staging run’s scope. The scheduled staging ZAP job passed in GitHub Actions after merge.
- **Capacity.** The local ramp verified stable latency and zero request failures through 50 concurrent users, the highest load tested. The staging baseline measured response times against the 300 ms p95 requirement.
- **Signed-in Lighthouse audits.** Signed-in screens are now audited. A synthetic account signs in on the production build (E2E stack), and Lighthouse runs three mobile navigations of Overview, Calendar, Nutrition Plans, My Goal and AI Assistant in that session. Medians: Performance ~90–100, Accessibility ~95–100, Best Practices ~96–100 across the five screens. Reports in `lighthouse-signed-in-2026-11-29/`.
- **LCOV coverage.** The reported LCOV percentages reflect unit and component test runs. SQL integration, browser and end-to-end test results are documented separately.
- **Code duplication.** The local jscpd scan measured 0.37% duplicated lines, primarily in focus-trap code shared by two dialogs. SonarQube reported 0.4% duplication on new code and 2.6% overall, both below 3%.
- **Moderate `i18next` advisory.** The project accepted the moderate advisory for the current release. A major-version upgrade requires compatibility verification with the localization suite.
- **Accessibility.** A formal WCAG conformance audit is outside the course scope.

## 13. Artifact index and how to reproduce

| Artifact | Location |
| --- | --- |
| Traceability matrix and requirements coverage | [`docs/tests/coverage/TRACEABILITY_MATRIX.md`](coverage/TRACEABILITY_MATRIX.md) |
| Code coverage report and raw CI summaries | [`docs/tests/coverage/CODE_COVERAGE.md`](coverage/CODE_COVERAGE.md), [`docs/tests/coverage/ci-c7616ac/`](coverage/ci-c7616ac/) |
| Non-functional test results | [`docs/tests/non-func-tests/NON_FUNCTIONAL_TESTS.md`](non-func-tests/NON_FUNCTIONAL_TESTS.md), [`docs/tests/non-func-tests/lighthouse-c7616ac/`](non-func-tests/lighthouse-c7616ac/), [`docs/tests/non-func-tests/k6-staging-2026-11-29.md`](non-func-tests/k6-staging-2026-11-29.md), [`docs/tests/non-func-tests/k6-staging-2026-11-23.md`](non-func-tests/k6-staging-2026-11-23.md), [`docs/tests/non-func-tests/k6-local-ramp-2026-11-29.md`](non-func-tests/k6-local-ramp-2026-11-29.md) |
| Penetration test reports (ZAP and manual) | [`docs/tests/non-func-tests/zap-2026-11-26/`](non-func-tests/zap-2026-11-26/README.md) (local stack), [`docs/tests/non-func-tests/zap-staging-2026-11-29/`](non-func-tests/zap-staging-2026-11-29/README.md) (staging) |
| SonarQube results and mitigation | [`docs/tests/quality/SONARQUBE_RESULTS.md`](quality/SONARQUBE_RESULTS.md), [`docs/tests/quality/sonarcloud-results-2026-11-29.md`](quality/sonarcloud-results-2026-11-29.md) |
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
npm run test:e2e                      # builds the frontend and runs it under the production CSP

npm run test:lighthouse               # Lighthouse CI (needs Chrome)
PERF_SMOKE=1 node tests/performance/local.mjs                # k6 local smoke (needs k6 1.5.0)
PERF_PROFILE=ramp node tests/performance/local.mjs           # k6 local ramp to 50 users
```

# Non-functional tests and results

This document covers the performance, accessibility, security, penetration and AI resilience tests carried out for Healthora, and their results. The requirements are NFR-01 to NFR-09 and the acceptance scenarios are NFT-01 to NFT-04 in the [Requirement Specification Report](../../diagrams/requirement_specification_report.md#10-non-functional-requirements). Detailed procedures stay in the task documents under [`docs/testing/`](../../testing/). This file summarizes what was tested and what the results mean.

| Area | Tool | Requirement | Where it runs | Result |
| --- | --- | --- | --- | --- |
| Backend API performance | Grafana k6 1.5.0 | NFR-01 / NFT-01 | Railway staging (baseline) and local loopback (baseline and ramp to 50 users) | Staging p95 120–237 ms at the current revision; local ramp p95 ≤ 7 ms at 50 users; 0% failures |
| Frontend performance and accessibility | Lighthouse CI 0.16.1 (Lighthouse 13.6.0) | NFR-05, FR-31 | Every PR to `main` and every push to `main` | Performance 100, Accessibility 100, Best Practices 100 |
| Dependency vulnerabilities | `npm audit --audit-level=high` | NFR-08 | Every PR and push | 0 high or critical |
| Secret leakage | Gitleaks v8.29.0 | NFR-08 | Every PR and push | No leaks found |
| API security boundaries | `node:test` security suite | NFR-02, NFR-03 | Every PR and push | 3/3 passed |
| Transient PDF handling | `node:test` residue check | FR-20, NFR-03 | Every PR and push | 1/1 passed |
| Ownership and AI quotas against real SQL | PostgreSQL 18 integration suite | NFR-02, FR-29 | Every PR and push | 43/43 passed |
| Penetration testing | OWASP ZAP 2.17.0 (passive and authenticated active), 18 manual attacks, automated attack-class suites | NFR-02, NFR-03 | Local Docker stack, CI and Railway staging ([4.4](#44-staging-scan-and-csp-confirmation-status)) | 0 High or Medium; staging HSTS Low fixed; 18/18 local and 17/17 staging manual attacks blocked |
| AI resilience and safety | `node:test`, SQL, Playwright | NFR-04, NFR-09 | Every PR and push | All passed |
| Static analysis (SAST) | SonarQube Cloud | NFR-06 | Every PR and push | Quality Gate passed, 0 issues on `main` after PR #122. See [quality results](../quality/SONARQUBE_RESULTS.md) |

CI results refer to `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) (2026-11-29): [Security checks](https://github.com/musainanc/Healthora/actions/runs/46246224939), [Lighthouse CI](https://github.com/musainanc/Healthora/actions/runs/46246224952), [Backend SQL integration](https://github.com/musainanc/Healthora/actions/runs/46246224941). The k6 staging baseline and the ZAP scan carry their own dates and revisions.

## 1. Backend performance (k6)

**Goal.** NFR-01 requires p95 latency below 300 ms for the main non-AI REST requests. The k6 baseline from [T07](https://github.com/musainanc/Healthora/issues/52) ([PR #100](https://github.com/musainanc/Healthora/pull/100)) measures the endpoints that the dashboard loads.

**Workload.** The runner first calls the public health endpoint. It then signs in a dedicated synthetic Firebase account and runs `GET /api/v1/dashboard`, `GET /api/v1/calendar` (six Istanbul dates) and `GET /api/v1/progress` one after another in each iteration. Each phase uses 5 virtual users for 30 seconds with 1 second of think time, so at most five requests are in flight. A synthetic fixture provides a full 21-day plan with three meals a day, four check-ins, three weights, a profile and a weight-loss goal. Every response is checked for status 200 and the expected plan, calendar and progress fields. Each endpoint has its own threshold. A breached threshold makes k6 exit nonzero.

The harness is covered by its own tests ([`config.test.js`](../../../tests/performance/config.test.js), [`k6.test.mjs`](../../../tests/performance/k6.test.mjs)). Staging runs can only target the canonical Railway staging origin. Local runs can only target an explicit IPv4 loopback origin. A failing health check stops the run before any authenticated request is sent. The [`Backend performance baseline`](../../../.github/workflows/performance.yml) workflow runs the same harness against staging on manual dispatch for a verified deployed revision. Procedure: [PERFORMANCE_BASELINE.md](../../testing/PERFORMANCE_BASELINE.md).

**Results on Railway staging at the current revision (2026-11-29, deployed commit `af1df8f`).** All four endpoints met their thresholds and NFR-01 with 0% failures: health 119.66 ms, dashboard 237.23 ms, calendar 136.67 ms and progress 138.93 ms p95 ([workflow run](https://github.com/musainanc/Healthora/actions/runs/46253513535), [results](k6-staging-2026-11-29.md)).

**First results on Railway staging (2026-11-23, deployed commit `6c0a5f5`, Amsterdam region, Supabase pooler in Frankfurt).** Dated result file: [k6-staging-2026-11-23.md](k6-staging-2026-11-23.md).

| Endpoint | Requests | Requests/s | p95 | CI ceiling | NFR-01 target | HTTP failures | Failed checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `GET /api/v1/health` | 145 | 4.71 | 77.17 ms | 700 ms | 300 ms | 0% | 0 |
| `GET /api/v1/dashboard` | 115 | 3.80 | 201.14 ms | 900 ms | 300 ms | 0% | 0 |
| `GET /api/v1/calendar` | 115 | 3.80 | 92.56 ms | 800 ms | 300 ms | 0% | 0 |
| `GET /api/v1/progress` | 115 | 3.80 | 99.40 ms | 600 ms | 300 ms | 0% | 0 |

**Local repeatability (2026-11-23, Express and PostgreSQL 18.7 on one machine):** health 3.35 ms, dashboard 11.20 ms, calendar 4.26 ms, progress 2.84 ms p95, with 150 requests per endpoint and 0% failures.

**Interpretation.**

- All four endpoints meet NFR-01 with a wide margin. The dashboard is the heaviest request because it combines the profile, metrics, the current plan day and check-in in one database snapshot, and it still uses about two thirds of the 300 ms budget.
- The gap between local results (about 3–11 ms) and staging (77–201 ms) is mostly network distance between the application, the database and the load generator, not application processing time.
- Two earlier staging runs with the backend in Virginia exceeded the dashboard ceiling (1,698.70 ms and 1,508.03 ms p95) because each request crossed the Atlantic to the Frankfurt database. The backend was moved to Amsterdam, and the same thresholds then passed. Region placement matters more than code for latency in this architecture.
- The baseline is paced: it shows the latency a small number of concurrent users can expect. The ramp below adds a stress view.
- A negative smoke test confirmed that the gate works: a synthetic HTTP 503 from health made k6 exit with code 99, and no authenticated phase started.

**Ramp (stress) test on the local stack (2026-11-29).** A short stress run complements the paced baseline. `PERF_PROFILE=ramp` raises each phase from 0 to 10, 25 and 50 virtual users over 90 seconds, holds 50 users for 30 seconds and ramps down, with the same thresholds and response checks. It ran against the real Express app and a disposable PostgreSQL 18 database on one workstation, with `main` at `c7616ac` plus this PR. The runner refuses the ramp for the staging origin, so shared staging only receives the paced baseline. Full results: [k6-local-ramp-2026-11-29.md](k6-local-ramp-2026-11-29.md).

| Endpoint | Baseline p95 (5 users) | Ramp p95 (up to 50 users) | Ramp requests | HTTP failures |
| --- | ---: | ---: | ---: | ---: |
| `GET /api/v1/health` | 1.01 ms | 0.50 ms | 3,545 | 0% |
| `GET /api/v1/dashboard` | 9.28 ms | 7.01 ms | 3,513 | 0% |
| `GET /api/v1/calendar` | 3.50 ms | 2.50 ms | 3,513 | 0% |
| `GET /api/v1/progress` | 3.00 ms | 2.00 ms | 3,513 | 0% |

At ten times the baseline concurrency (about 81 authenticated requests per second), latency did not grow, no request failed and every response check passed. The ramp did not reach a saturation point, so it shows headroom rather than maximum throughput. It measures application and database time on loopback, without the network distance that dominates the staging figures.

## 2. Frontend performance and accessibility (Lighthouse CI)

**Goal.** Measure the load performance, accessibility and best practices of the production frontend build ([T08](https://github.com/musainanc/Healthora/issues/54), [PR #104](https://github.com/musainanc/Healthora/pull/104)).

**Method.** The workflow builds the Vite production bundle with environment values disabled and serves it on loopback. Before collection, Playwright opens that build and requires the visible signed-out welcome heading and Log In button. Lighthouse then audits three simulated mobile navigations of `/`. The median of the three runs is reported. Procedure: [LIGHTHOUSE_BASELINE.md](../../testing/LIGHTHOUSE_BASELINE.md).

**Results at `c7616ac`** ([run](https://github.com/musainanc/Healthora/actions/runs/46246224952); copied artifacts in [`lighthouse-c7616ac/`](lighthouse-c7616ac/), including the [summary](lighthouse-c7616ac/summary.md) and the representative [HTML report](lighthouse-c7616ac/welcome-run-3.report.html)):

| Run | Performance | Accessibility | Best Practices | FCP | LCP | TBT | CLS | Speed Index |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 100 | 100 | 100 | 0.8 s | 0.8 s | 0 ms | 0 | 0.9 s |
| 2 | 100 | 100 | 100 | 0.8 s | 0.8 s | 0 ms | 0 | 1.0 s |
| 3 | 100 | 100 | 100 | 0.8 s | 0.8 s | 0 ms | 0 | 0.9 s |
| **Median** | **100** | **100** | **100** | | | | | |

**Interpretation.** The audited page is the redesigned welcome page from PR #116 (Figure 4b in the report shows Lighthouse's own final screenshot). Accessibility rose from 92 at `b3811d9` to 100: the only failed audit then, `color-contrast`, no longer fails after the redesign. Largest Contentful Paint at 0.8 s is well under the 2.5 s "good" boundary, and the layout does not shift. The only failing audit is `valid-source-maps`, which has no weight in the Best Practices score. The production build deliberately ships without source maps.

**Scope limit.** Lighthouse audits only the signed-out welcome page, because the CI build has no Firebase session. Signed-in screens are covered for accessibility behavior by the Playwright keyboard, narrow-viewport and accessible-status tests listed in the [traceability matrix](../coverage/TRACEABILITY_MATRIX.md) (FR-31, NFR-05), but not for Lighthouse scores. Authenticated Lighthouse audits with a synthetic session remain future work.

## 3. Security testing

Security testing was delivered in [T09](https://github.com/musainanc/Healthora/issues/60) ([PR #112](https://github.com/musainanc/Healthora/pull/112)) as the [`Security checks`](../../../.github/workflows/security.yml) workflow, which runs on every PR and every push to `main`. Full report: [SECURITY_REPORT.md](../../testing/SECURITY_REPORT.md).

### 3.1 Dependency audit

`npm audit --audit-level=high` runs separately for the frontend and backend lockfiles. Any high or critical advisory, or a registry error, fails the job.

| Finding (initial T09 audit) | Remediation | Status at `c7616ac` |
| --- | --- | --- |
| High: transitive `@grpc/grpc-js` through Firebase ([GHSA-m9gg-hp2v-232j](https://github.com/advisories/GHSA-m9gg-hp2v-232j), [GHSA-f596-whhp-79r4](https://github.com/advisories/GHSA-f596-whhp-79r4)) | npm override to 1.13.6 | Fixed |
| High: `re2js` regular-expression library ([GHSA-gg6h-894w-4m9c](https://github.com/advisories/GHSA-gg6h-894w-4m9c)) | Resolved to 2.10.0 | Fixed |
| High: backend PDF parser ([GHSA-hq66-cqwq-w95j](https://github.com/advisories/GHSA-hq66-cqwq-w95j)) | PDF.js upgraded to 6.5.438. PDF and SQL suites re-run with synthetic documents | Fixed |
| Moderate: `i18next` deep-extend DoS ([GHSA-6jcc-5g8w-32mx](https://github.com/advisories/GHSA-6jcc-5g8w-32mx)) | The fix is a breaking major upgrade. The application never merges untrusted objects into i18next resources, so the risk is accepted until a compatible upgrade is tested | Accepted, tracked |

The backend reports 0 vulnerabilities. The frontend reports 0 high or critical findings and the single moderate advisory above.

### 3.2 Secret scanning

Gitleaks v8.29.0 scans the full Git history with redaction on every run. A checksum-verified local run scanned 340 commits. The CI run at `c7616ac` scanned 387 commits and reported **no leaks found**. Local environment files (`*.local`, `backend/.env`) and the local database CA certificate are excluded by `.gitignore`. Deployment settings are stored as Railway variables and GitHub Actions secrets.

### 3.3 API security boundary tests

[`backend/test/security/http-boundary.test.js`](../../../backend/test/security/http-boundary.test.js) contains three tests that act as an automated attack harness against the real Express app:

1. **Authentication bypass.** Missing, malformed, invalid and expired credentials receive the same safe 401 on every protected route. No identity is exposed, errors are not cached and no SQL query runs.
2. **Stored and reflected XSS and input tampering.** Inert markup is sent through plan, weight and chat inputs. Responses stay JSON with `nosniff`. Invalid fields return the standard 422 envelope without echoing the submitted text. Oversized weight JSON returns 413. No resource query or AI call is made.
3. **SQL injection.** Eight SQL-shaped values are sent in plan, weight and chat path parameters, typed JSON fields and pagination cursors. Each returns the exact 422 envelope with no database diagnostics, and only the verified-account lookup reaches SQL.

The workflow also runs the PDF temporary-file residue check (valid, corrupt and oversized synthetic PDFs leave the temporary directory empty) and the full PostgreSQL ownership and quota suite (43 tests). A component test confirms that stored markup in chat messages renders as literal text.

**Results at `c7616ac`:** security suite 3/3, PDF residue 1/1, ownership and quotas 43/43, all passed.

## 4. Penetration testing

Penetration testing was carried out at three levels. Each level targets the same attack surface: authentication, cross-account access (IDOR), input validation and file upload.

### 4.1 Automated attack-class tests (every PR)

Every class of attack the team tested manually is also an automated regression test, so a fix cannot regress unnoticed:

| Attack class | Automated test | Expected secure behavior | Result |
| --- | --- | --- | --- |
| Missing, forged, expired token | `http-boundary.test.js`, `auth.test.js`, `app-contract.test.js` | 401 before body parsing or SQL | Passed |
| Caller-supplied identity fields | `auth.test.js` "…ignore caller-supplied identities", `integration-tests/auth.js` | Server uses the verified Firebase UID only | Passed |
| IDOR on plans, conversations, weights, PDF threads | `integration-tests/plans.js`, `chat.js`, `profile-weights.js`, `pdf-insights.js`, `app-contract.test.js` | Same 404 as a missing resource; no foreign data | Passed |
| Direct database access with a user role | `schema.test.js` (RLS on all nine tables, anonymous reads denied) | Each identity sees only its own rows | Passed |
| SQL injection | `http-boundary.test.js` (8 payloads) | 422, no diagnostics, no resource query | Passed |
| XSS (stored and reflected) | `http-boundary.test.js`, `AssistantChat.test.jsx` | Not reflected; rendered as literal text | Passed |
| Oversized bodies | `http-boundary.test.js`, `plans.test.js` (2 MiB limit) | 413 standard envelope | Passed |
| Malicious or disguised PDFs (wrong MIME, fake `%PDF-` signature, encrypted, oversized, multiple files) | `pdf-insights.test.js`, `pdf-reader.test.js`, `AssistantChatPdf.test.jsx`, `tests/e2e/pdf-upload.spec.js` | Rejected before parsing, buffer cleared | Passed |
| Prompt injection through PDF text | `pdf-reader.test.js` "only recognised tests leave the worker, and only masked rows reach AI row matching" | Untrusted text never reaches the model as instructions | Passed |
| Abuse of paid AI endpoints | `ai-rate-limit.test.js`, `integration-tests/chat.js` and `pdf-insights.js` (G28 quotas) | Per-account quota enforced before parsing or provider work | Passed |
| CORS misuse | `app-contract.test.js` "a disallowed origin receives no CORS grant on preflight" | No CORS grant | Passed |

### 4.2 OWASP ZAP scan of the full stack (2026-11-26)

The complete stack ran locally in Docker: a disposable PostgreSQL 18 database with the real migrations, the real Express API, and the production frontend build served by `vite preview`, the same server Railway staging uses. OWASP ZAP 2.17.0 (the digest-pinned image from the security workflow) ran two scans:

- a **passive baseline scan** of the frontend;
- an **authenticated active scan** of all 29 API operations, logged in as a synthetic account, using an OpenAPI definition of every registered route.

Full reports, the scan definition and the commands: [`zap-2026-11-26/`](zap-2026-11-26/README.md).

| Scan | URLs | Rules passed | High | Medium | Low | Info |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frontend, before fix | 8 | 61 | 0 | 2 | 5 | 2 |
| Frontend, after fix | 8 | 65 | 0 | **0** | 1 | 2 |
| API, authenticated active scan | 84 | 119 | 0 | 0 | 0 | 2 |

The active API scan applied SQL injection (including PostgreSQL time-based), reflected and persistent XSS, path traversal, remote file inclusion, CRLF, SSI, XSLT and remote code execution rules to every parameter. **No rule raised an alert.** The frontend scan found missing browser security headers: CSP and anti-clickjacking (Medium), and `nosniff`, Permissions-Policy and cross-origin policies (Low). They were fixed by adding a strict CSP and the missing headers to the `vite preview` configuration. A second scan confirmed the fix. One Low finding (Cross-Origin-Embedder-Policy) is accepted, because Healthora needs no cross-origin isolation and `require-corp` could block the Firebase authentication frame.

The `staging-passive-baseline` job of the [security workflow](../../../.github/workflows/security.yml) is meant to run the same passive scan against Railway staging on a daily schedule and on manual dispatch. Its status is in [section 4.4](#44-staging-scan-and-csp-confirmation-status).

### 4.3 Manual attacks with two accounts

ZAP cannot test authorization between users. During the same session, 18 manual requests were sent with account A's token against account B's resources and with forged inputs. All 18 behaved securely:

| Group | Checks | Observed |
| --- | --- | --- |
| Authentication | No token, `Basic` scheme, forged token | 401 in every case |
| Cross-account access | A reads, posts to and deletes B's conversation; edits and deletes B's weight; activates a foreign plan | Same 404 as a missing resource; B's data unchanged |
| Identity override | `"userId": "2"` in A's profile update | 422, rejected |
| Input validation | SQL-shaped path ID, 3 MiB body, wrong content type | 422, 413, 415 |
| File upload | Forged `%PDF-` header, random bytes as `application/pdf`, PDF declared as `text/plain` | 422, 415, 422; nothing stored |
| Abuse limits | Repeated AI requests | 429 per-account quota, before the upload is read |
| CORS | Preflight from `https://evil.example` | No CORS grant |

These requests and the ZAP scans in section 4.2 ran against the **local Docker stack**. The API there used the E2E suite's synthetic token verifier instead of Firebase, so those runs test Healthora's own authentication and authorization code. The same requests were repeated on staging with real Firebase tokens (section 4.4).

The automated tests in section 4.1 encode each attack class, so the secure behavior is re-checked on every PR.

### 4.4 Staging scan and CSP confirmation status

Staging was offline in the morning of 2026-11-29 and came back with the `test_work` branch deployed. The checks below were then run against Railway staging with two new synthetic accounts. Musa İnanç approved them, also on behalf of Ege Timor. Full results: [`zap-staging-2026-11-29/`](zap-staging-2026-11-29/README.md).

| Item | Status | Evidence |
| --- | --- | --- |
| Signed-in flows under the new CSP, on staging | **Done.** Two new accounts signed up, completed onboarding, opened every screen and the profile dialog, reloaded and logged out. **0 CSP violations.** A failed sign-in reached the Firebase Authentication endpoint under the policy | [README §1](zap-staging-2026-11-29/README.md#1-csp-in-the-browser-signed-out-and-signed-in) |
| Signed-in flows under the new CSP, production build | **Done.** All 26 E2E journeys, including chat and PDF upload, run on the production build under the CSP with 0 violations | This PR's `e2e` check |
| ZAP passive scan of staging | **Done.** Frontend: no High or Medium. One new Low, a missing HSTS header, was fixed and re-scanned. API: informational alerts only | [README §2](zap-staging-2026-11-29/README.md#2-owasp-zap-passive-baseline) |
| `staging-passive-baseline` CI job | **Configured, passes after merge.** `SECURITY_STAGING_ORIGIN` is now set, and the [dispatched run](https://github.com/musainanc/Healthora/actions/runs/46250966440) scanned staging. It exited with code 2 on two informational notes. The rules file added in this PR ignores only those two; with it, the same scan exits 0. The job runs from `main` | Earlier runs: [2026-11-27](https://github.com/musainanc/Healthora/actions/runs/45984998542), [2026-11-28](https://github.com/musainanc/Healthora/actions/runs/46134515234), both stopped by the missing variable |
| Manual attacks on staging | **Done.** 17 of 17 behaved securely with real Firebase tokens. PEN-17 (AI quota) was not run, to avoid paid model calls. The raw output is in the repository | [manual-checks.txt](zap-staging-2026-11-29/manual-checks.txt) |
| Earlier manual staging assessment reported in [issue #76](https://github.com/musainanc/Healthora/issues/76) | Superseded by the recorded run above. Its own raw results were never added | — |
| Authenticated active ZAP scan of staging | Not run, by decision. It would write attack payloads into the shared staging database. The active scan ran on the local stack with the same code; on staging, the passive scan covers the deployed configuration and the manual attacks cover the real Firebase authentication path. See the [report, section 6.4](../SOFTWARE_TESTING_REPORT.md#64-penetration-testing) | [Local scan](zap-2026-11-26/README.md) |
| k6 on staging at the current revision | **Baseline done** at `af1df8f`: all p95 under 300 ms, 0% failures. The ramp was not run on staging; it ran on the local stack | [k6-staging-2026-11-29.md](k6-staging-2026-11-29.md) |

## 5. AI resilience and safety

| Scenario | Tests | Result |
| --- | --- | --- |
| Upstream 503 → `502 Bad Gateway`; deadline → `504 Gateway Timeout` (NFR-04, FR-28) | `gemini-chat.test.js`, `integration-tests/chat.js`, `ai-reliability.test.js`; G31 verification recorded `504 AI_TIMEOUT` with a failed assistant turn | Passed |
| Model overload and failover | `ai-reliability.test.js` "overloaded or unknown models fail over to the next configured model", "a rate-limited model cools down…" | Passed |
| UI stays usable and retries without duplicates | `AssistantChat.test.jsx` (16 tests), `tests/e2e/chat.spec.js` | Passed |
| Malformed AI plan output never reaches the database | `plan-proposals.test.js`, `NutritionPlans.test.jsx` | Passed |
| Out-of-scope or diagnostic requests are declined; active plan unchanged (NFR-09) | `g28-safety.test.js`, `integration-tests/chat.js` "G28 stores a localized refusal and preserves the active plan" | Passed |
| Only approved, genuinely cited sources are shown | `gemini-chat.test.js`, `g28-safety.test.js` "malformed decisions and unapproved source claims fail closed" | Passed |
| Error logs contain no health data (NFR-03) | `g28-safety.test.js` "Gemini failures log only model and status and return a safe error" | Passed |

All AI tests use deterministic stubs. Routine CI makes no paid model calls.

## 6. How findings are handled

| Severity | Rule | Examples from this project |
| --- | --- | --- |
| Critical or high (security, data ownership, transaction integrity) | Blocks merge and release. Fixed in an issue-linked PR with a regression test, then the same tool is re-run on the fix | npm high advisories fixed in #112; SonarQube security findings fixed in #114 |
| Medium | Fixed in the next task touching the area, or accepted with a written rationale and owner | The 22 SonarQube reliability findings at `c7616ac`, fixed in PR #122; `i18next` moderate advisory, accepted |
| Low or informational | Recorded and handled during routine cleanup, or accepted with a rationale | Lighthouse color-contrast audit (fixed by the redesign); ZAP Cross-Origin-Embedder-Policy (accepted) |

The ZAP header findings in section 4.2 show the full cycle: found by the scanner, fixed in configuration, verified by a second scan, with the remaining Low item accepted in writing.

Every fix must keep all suites green. A rerun is not accepted until the original failure has been investigated, and links to earlier failures are kept. The release gate in [RELEASE_CHECKLIST.md](../../testing/RELEASE_CHECKLIST.md) blocks production approval while any critical or high finding, cross-account access or transaction violation is unresolved.

# Requirements traceability matrix

This matrix links every Revision 2 requirement in the [Requirement Specification Report](../../diagrams/requirement_specification_report.md) to the automated tests that verify it. Requirement IDs (FR, NFR), acceptance scenarios (FT, NFT), user stories (US) and use cases (UC) follow that report. Acceptance scenarios are defined in [Test Specifications](../../diagrams/test_specifications.md).

Evidence revision: `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) (2026-11-29). All suites listed below passed on that revision in GitHub Actions: [Healthora CI](https://github.com/musainanc/Healthora/actions/runs/46246224970), [Backend SQL integration](https://github.com/musainanc/Healthora/actions/runs/46246224941), [Dashboard browser checks](https://github.com/musainanc/Healthora/actions/runs/46246224937), [Security checks](https://github.com/musainanc/Healthora/actions/runs/46246224939), [SonarQube](https://github.com/musainanc/Healthora/actions/runs/46246224940) and [Lighthouse CI](https://github.com/musainanc/Healthora/actions/runs/46246224952). Tests added after `c7616ac`, in PR #122 and this PR, are marked in the [module index](#test-module-index) and ran in those PRs' checks.

## Test levels

| Code | Test level | Runner and location | Tests at `c7616ac` |
| --- | --- | --- | ---: |
| FE | Frontend unit and component tests | Vitest + Testing Library (`src/**/*.test.*`, `tests/functional.test.js`) and `node:test` (`tests/*.test.js`) | 148 + 21 |
| BE | Backend unit and API contract tests (test doubles, loopback HTTP) | `node:test` (`backend/test/*.test.js`) | 226 |
| SEC | Backend HTTP security boundary tests | `node:test` (`backend/test/security/`) | 3 |
| SQL | Integration tests against a disposable PostgreSQL 18 database running the real migrations | `node:test` (`backend/test/integration/`, `backend/integration-tests/`) | 43 |
| BR | Focused browser tests of dashboard and onboarding screens | Playwright, Chromium (`tests/browser/`) | 13 |
| E2E | End-to-end tests in which a real React app calls the real Express API and PostgreSQL | Playwright, Chromium (`tests/e2e/`) | 25 |
| PERF | API load baseline | Grafana k6 1.5.0 (`tests/performance/`) | 5 harness tests, staging baseline, local ramp |
| LH | Frontend performance and accessibility | Lighthouse CI (`tests/lighthouse/`) | 3 audited runs |
| PEN | Penetration and security assessment | Automated attack-class tests (SEC, SQL), OWASP ZAP scans of the local stack and of staging, manual attacks | see [security results](../non-func-tests/NON_FUNCTIONAL_TESTS.md#3-security-testing) |

Paths in the tables are relative to the repository root. Test titles are quoted from the source files, sometimes shortened.

## Functional requirements

### Accounts and health profiles (FT-01, FT-02)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-01 | Firebase email/password registration and login; the backend resolves or creates `app_users` from the verified Firebase UID | [`src/App.test.jsx`](../../../src/App.test.jsx) TC-01 to TC-07 (valid and invalid login, empty fields, Firebase failure, loading state, duplicate submissions) · [`tests/functional.test.js`](../../../tests/functional.test.js) "FT-01 client: registers an account, saves its display name and opens health profile onboarding" · [`backend/test/auth.test.js`](../../../backend/test/auth.test.js) "both account endpoints use the verified UID and ignore caller-supplied identities" · [`backend/integration-tests/auth.js`](../../../backend/integration-tests/auth.js) "H2 bootstraps accounts once and resolves ownership using real PostgreSQL" · [`tests/e2e/account.spec.js`](../../../tests/e2e/account.spec.js) "a synthetic account completes onboarding and reloads its saved profile" | FE, BE, SQL, E2E |
| FR-02 | Sign out returns to the signed-out view; authentication failures are explained | `src/App.test.jsx` TC-02 to TC-05 and TC-10 to TC-12 · [`src/services/authMessages.test.js`](../../../src/services/authMessages.test.js) (all Firebase error codes and fallbacks) · [`tests/i18n.test.js`](../../../tests/i18n.test.js) "Firebase errors use translated known messages or a safe generic fallback" · [`tests/e2e/navigation.spec.js`](../../../tests/e2e/navigation.spec.js) "after logout and Back, the same account signs in to the overview…" | FE, E2E |
| FR-03 | Every protected request verifies the Firebase ID token; missing, invalid or expired tokens receive 401 | `backend/test/auth.test.js` "invalid and expired Firebase tokens receive the same safe 401 response and bypass SQL" · [`backend/test/app-contract.test.js`](../../../backend/test/app-contract.test.js) "every protected v1 route authenticates before parsing a body or querying PostgreSQL" · [`backend/test/security/http-boundary.test.js`](../../../backend/test/security/http-boundary.test.js) "protected API responses reject unauthenticated callers without exposing identity or caching errors" · [`src/services/apiClient.test.js`](../../../src/services/apiClient.test.js) "forces one Firebase refresh on 401 and replays the same serialized request" | BE, SEC, FE |
| FR-04 | Create, read and update the one-to-one profile with validated fields; omitted values stay unset | [`backend/test/profile-weights.test.js`](../../../backend/test/profile-weights.test.js) "validation rejects invalid weights, dates, identifiers and caller-supplied ownership before writes" · [`backend/integration-tests/profile-weights.js`](../../../backend/integration-tests/profile-weights.js) "H3 persists profiles and weight history with deterministic ordering and owner isolation" · [`src/services/accountProfile.test.js`](../../../src/services/accountProfile.test.js) "applies only edited fields to the latest profile and preserves other dietary data" · [`tests/browser/onboarding.spec.js`](../../../tests/browser/onboarding.spec.js) "weight, goal and profile changes survive a reload, with feedback for rejected writes" · [`src/components/auth/AccountSession.test.jsx`](../../../src/components/auth/AccountSession.test.jsx) "sign-up steps 2 and 3 validate each answer and save the weight once before the profile and goal" | BE, SQL, FE, BR |
| FR-05 | Views show saved values or incomplete onboarding | `tests/browser/onboarding.spec.js` "an existing partial profile can be completed without clearing its goal or dietary preferences" · [`src/components/AccountDashboard.test.jsx`](../../../src/components/AccountDashboard.test.jsx) "renders empty and incomplete data without inventing a goal, meals or measurements" · `tests/e2e/account.spec.js` "a synthetic account completes onboarding and reloads its saved profile" | FE, BR, E2E |

### Metabolic metrics and weight goals (FT-03, FT-04)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-06 | BMI from current height and latest weight | [`backend/test/health-metrics.test.js`](../../../backend/test/health-metrics.test.js) "H4 calculation for …" (table of formula cases) · [`tests/dashboardGoals.test.js`](../../../tests/dashboardGoals.test.js) "classifies the server BMI at each category boundary and leaves missing values unclassified" · `backend/integration-tests/profile-weights.js` "H4 saves goal metadata, recomputes owned metrics and leaves the published plan intact" | BE, FE, SQL |
| FR-07 | Mifflin-St Jeor BMR with age derived from `birth_date` | `backend/test/health-metrics.test.js` "the 18-year BMR threshold uses Istanbul midnight", "a February 29 birthday advances on March 1 in a non-leap year" | BE |
| FR-08 | Missing inputs are reported; plan generation snapshots its inputs | `backend/test/health-metrics.test.js` · [`backend/test/chat-context.test.js`](../../../backend/test/chat-context.test.js) "chat omits G12 metrics that are unavailable" · [`backend/integration-tests/plans.js`](../../../backend/integration-tests/plans.js) "G09 saves and activates owned plans transactionally in PostgreSQL" · [`src/components/Dashboard.test.jsx`](../../../src/components/Dashboard.test.jsx) "a populated profile can have no weight or active plan…" | BE, SQL, FE |
| FR-09 | Set or change a loss, maintenance or gain goal; start weight from the latest measurement | `backend/integration-tests/profile-weights.js` "H4 saves goal metadata…" · `src/components/Dashboard.test.jsx` "the goal view shows saved account data and needs account edits to render" · [`tests/dashboardNavigation.test.js`](../../../tests/dashboardNavigation.test.js) "the goal view shows the saved weight, target and server goal type" · `tests/browser/onboarding.spec.js` | SQL, FE, BR |
| FR-10 | Goal and progress views; a routine measurement keeps the goal baseline | [`backend/test/progress.test.js`](../../../backend/test/progress.test.js) "weight progress uses the goal direction and the precision of stored measurements" · [`backend/test/integration/progress.test.js`](../../../backend/test/integration/progress.test.js) "G22 uses only owned measurements and leaves adherence unchanged when weight changes" · `backend/integration-tests/profile-weights.js` "H4 …" | BE, SQL |

### Weight history and daily plan adherence (FT-05)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-11 | Record positive, current or historical weights, several per day | `backend/test/profile-weights.test.js` · `tests/dashboardGoals.test.js` "accepts Turkish and dot decimals and rejects invalid weight inputs", "accepts the API measurement range and rejects excess precision" · `backend/integration-tests/profile-weights.js` "H3 …" | BE, FE, SQL |
| FR-12 | Chronological trend; current weight from the latest measurement | `backend/integration-tests/profile-weights.js` "H3 … deterministic ordering…" · `src/components/Dashboard.test.jsx` "chart keeps the latest API-ordered reading on each Istanbul date and respects gaps in time" · [`tests/e2e/dashboard.spec.js`](../../../tests/e2e/dashboard.spec.js) "mobile weight chart shows only measured Istanbul dates and uses the latest reading on each day" | SQL, FE, E2E |
| FR-13 | Yes/No check-in for today in `Europe/Istanbul`, one row per user and date, streak derived at read time | [`backend/test/check-ins.test.js`](../../../backend/test/check-ins.test.js) "check-in writes bind the verified owner, calculate one local date and preserve conflicts" · [`backend/test/integration/check-ins.test.js`](../../../backend/test/integration/check-ins.test.js) "G16 stores only today and reads owned Yes, No and unanswered history", "G16 applies the new Istanbul date to check-ins and activation at midnight" · `backend/test/integration/progress.test.js` "G22 reads an owned streak across plan versions and stops at the first No or missing day" · [`tests/calendar.test.js`](../../../tests/calendar.test.js) "uses the Istanbul calendar date on both sides of local midnight" · [`tests/e2e/calendar-check-ins.spec.js`](../../../tests/e2e/calendar-check-ins.spec.js) | BE, SQL, FE, E2E |

### 21-day cyclic diet plans and calendar (FT-06, FT-07)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-14 | AI plan proposal validated as exactly 21 days with meals; preview before saving | [`backend/test/plan-proposals.test.js`](../../../backend/test/plan-proposals.test.js) "plan previews validate provider output and never write through the HTTP route" · [`backend/test/ai-reliability.test.js`](../../../backend/test/ai-reliability.test.js) "a full plan is generated as three parallel weekly requests" · [`src/components/NutritionPlans.test.jsx`](../../../src/components/NutritionPlans.test.jsx) "generation shows progress, handles timeouts and invalid responses, and renders a reviewed preview" · `backend/integration-tests/plans.js` "G18 previews and revisions use owned data and only explicit approval writes a plan" · [`tests/e2e/nutrition-plans.spec.js`](../../../tests/e2e/nutrition-plans.spec.js) "reviews a named plan before an explicit save and separate activation" · [`backend/test/nutrition-targets.test.js`](../../../backend/test/nutrition-targets.test.js) "each goal has its own protein band" · [`backend/test/plan-nutrition-accuracy.test.js`](../../../backend/test/plan-nutrition-accuracy.test.js) "a new day far outside the protein or fat targets is rejected so another attempt runs" | BE, FE, SQL, E2E |
| FR-15 | An approved plan is saved in one transaction; a retry with the same `clientRequestId` resolves to the same plan | [`backend/test/plans.test.js`](../../../backend/test/plans.test.js) "plan save requires authentication and a complete 21-day proposal" · `backend/integration-tests/plans.js` "G09 saves and activates owned plans transactionally…" · [`backend/test/integration/schema.test.js`](../../../backend/test/integration/schema.test.js) "a failed commit of an incomplete plan rolls back its account, plan, day, and meal" · `src/components/NutritionPlans.test.jsx` "a failed save keeps the approval and request ID while activation remains a separate action" | BE, SQL, FE |
| FR-16 | A calendar date resolves to the stored cycle day (`dayNumber = days since start % 21 + 1`) | `backend/integration-tests/plans.js` "G13 reads owned calendar history and repeats the original days without generating or storing new ones" · [`backend/test/integration/dashboard.test.js`](../../../backend/test/integration/dashboard.test.js) "G23 composes a full plan day, check-in and metrics across Istanbul midnight on day 22" · [`backend/test/calendar.test.js`](../../../backend/test/calendar.test.js) · `tests/e2e/account.spec.js` "calendar reads the saved plan on its 22nd day and shows dates before activation as empty" | SQL, BE, E2E |
| FR-17 | Explicit activation archives the previous plan in the same transaction; at most one active plan | `backend/integration-tests/plans.js` "G09 …" · [`backend/test/plan-lifecycle.test.js`](../../../backend/test/plan-lifecycle.test.js) "a plan can be activated after a same-day check-in and starts tomorrow" · `backend/test/integration/check-ins.test.js` "G16 serializes a check-in racing activation with … first" (both lock orders) · `backend/test/integration/schema.test.js` "real constraints reject duplicate accounts and plans and enforce check-in ownership" · `src/components/NutritionPlans.test.jsx` "activation after a same-day check-in explains that the plan starts tomorrow" | SQL, BE, FE |
| FR-18 | Archived plans keep their content, calendar history and check-ins; revisions create a new version | `backend/integration-tests/plans.js` "G20 lists owned plan states and reads archived details without exposing foreign plans", "G13 calendar shows a replacement after HTTP activation and preserves the prior check-in" · `tests/e2e/account.spec.js` "calendar shows the archived and active plans on their effective dates in the same month" · `src/components/NutritionPlans.test.jsx` "a failed history page retries its cursor and an archived plan opens without activation", "an assistant plan change request revises the active plan as a reviewable preview" · [`backend/test/plan-rename.test.js`](../../../backend/test/plan-rename.test.js) "a plan can be renamed by its owner with a trimmed, bounded title" | SQL, E2E, FE, BE |

FR-17 note: the current [API contract](../../backend/API_CONTRACT.md) and [backend decisions](../../backend/DECISIONS.md) supersede the older wording that a same-day switch returns `409`. Activation after a same-day check-in succeeds and takes effect on the next Istanbul day. A stale date or plan precondition still returns `409`. The tests verify the current contract.

### Transient blood-test PDF interpretation (FT-08)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-19 | Upload a blood-test PDF in an owned conversation; ownership checked before extraction | [`backend/test/pdf-insights.test.js`](../../../backend/test/pdf-insights.test.js) "authentication and ownership precede parsing, and a disabled reader answers 503" · [`backend/integration-tests/pdf-insights.js`](../../../backend/integration-tests/pdf-insights.js) "G27 a PDF attached to an owned chat message reaches only that reply and is never stored" · [`src/components/AssistantChatPdf.test.jsx`](../../../src/components/AssistantChatPdf.test.jsx) "the client rejects wrong formats, fake signatures, oversized files and multiple files before sending" · [`tests/e2e/pdf-upload.spec.js`](../../../tests/e2e/pdf-upload.spec.js) | BE, SQL, FE, E2E |
| FR-20 | Temporary PDF copies and extraction data are discarded on success and failure | `backend/test/pdf-insights.test.js` "PDF uploads leave the process temporary directory empty after success and rejection", "reading failures map to their own codes, share a deadline and always clear the buffer" · Security workflow step "Check PDF temporary-file residue" · `backend/integration-tests/pdf-insights.js` "G27 … never stored" | BE, SEC, SQL |
| FR-21 | Educational, non-diagnostic interpretation with an explicit disclaimer (the assistant may name the condition a result pattern commonly points to, without a confirmed diagnosis, per the [G27 interpretation revision](../../backend/DECISIONS.md#g27-interpretation-revision-owner-decision-2026-11-28)) | `backend/test/pdf-insights.test.js` "lab replies get the v7 interpretation prompt, the report rows as data and an appended notice", "a lab disclaimer already in the reply is moved to the end" · [`backend/test/g28-safety.test.js`](../../../backend/test/g28-safety.test.js) "a provider policy block stops failover and produces a safe lab disclaimer" · [`backend/test/pdf-reader.test.js`](../../../backend/test/pdf-reader.test.js) "the status follows only the lab range or flag, never a range of our own" · [`backend/test/lab-food-options.test.js`](../../../backend/test/lab-food-options.test.js) "a vegetarian or vegan diet removes the foods it excludes" · [`backend/test/chat-context.test.js`](../../../backend/test/chat-context.test.js) "the latest lab interpretation stays in context after it leaves the history window" | BE |
| FR-22 | Only the interpretation text is persisted as an assistant message | `backend/test/pdf-insights.test.js` "a message with an attached PDF sends only recognised results to the reply and stores the text turn" · `backend/integration-tests/pdf-insights.js` "G27 …" · `tests/e2e/pdf-upload.spec.js` "an attached PDF is answered only after the user sends a message, and the text reloads from history" | BE, SQL, E2E |

### Conversational assistant, retrieval and personalization (FT-09)

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-23 | Ask wellness and nutrition questions in a new or owned conversation | [`backend/test/chat.test.js`](../../../backend/test/chat.test.js) · [`backend/integration-tests/chat.js`](../../../backend/integration-tests/chat.js) "conversations, messages and deletion are scoped to the verified owner" · [`src/components/AssistantChat.test.jsx`](../../../src/components/AssistantChat.test.jsx) "list failures recover and conversations can be created, renamed and deleted" · `tests/e2e/account.spec.js` "an authenticated account sends a chat message and reads the deterministic reply history" | BE, SQL, FE, E2E |
| FR-24 | Bounded context from history, profile, metrics, goal and active plan | `backend/test/chat-context.test.js` "chat supplies only the derived G12 metrics relevant to the caller question" · [`backend/test/gemini-chat.test.js`](../../../backend/test/gemini-chat.test.js) "Gemini receives bounded chat data and only cited approved URLs are returned" · `backend/integration-tests/chat.js` "G15 uses caller-owned context…", "G15 selects the requested day from the caller’s active plan without exposing plan identifiers" | BE, SQL |
| FR-25 | Retrieval of approved health and nutrition knowledge | `backend/test/gemini-chat.test.js` "the approved retriever limits excerpts, validates URLs, and supports empty results" · `backend/test/ai-reliability.test.js` "chat replies are available with only a Gemini key and no approved corpus" · `backend/test/g28-safety.test.js` "a plan retrieval timeout aborts the shared deadline before provider calls" | BE |
| FR-26 | Genuine source metadata and the educational disclaimer | `backend/test/gemini-chat.test.js` "… only cited approved URLs are returned" · `backend/test/g28-safety.test.js` "malformed decisions and unapproved source claims fail closed" · `backend/integration-tests/chat.js` "G15 … persists citations across replay and history reads" | BE, SQL |
| FR-27 | Messages persisted in sequence; a retry with the same request ID creates no duplicates | `backend/integration-tests/chat.js` "concurrent distinct and duplicate turns retain unique ordered positions and paginate", "a failed assistant reply retries in place and a pending retry is not duplicated" · `src/components/AssistantChat.test.jsx` "a transport failure preserves the request ID when the user retries", "a lost send response recovers the matching stored reply without a second POST" | SQL, FE |
| FR-28 | Upstream failure maps to 502, deadline to 504; the UI keeps the conversation and offers a retry | `backend/test/gemini-chat.test.js` "provider failures and unusable structured replies expose only a generic 502", "a provider request shares the same deadline and receives cancellation" · `backend/integration-tests/chat.js` "G15 returns safe provider failures and stores the corresponding failed assistant turns", "timed-out and unusable replies leave safe failed messages" · [`tests/e2e/chat.spec.js`](../../../tests/e2e/chat.spec.js) "chat retries a failed reply and restores or deletes persisted history" · `src/components/AssistantChat.test.jsx` "a persisted failed reply is retried using the original message pair" | BE, SQL, E2E, FE |
| FR-29 | Only caller-scoped data; retrieved and uploaded content has no authority | `backend/test/pdf-reader.test.js` "only recognised tests leave the worker, and only masked rows reach AI row matching", "masked rows drop personal rows, mask every digit and are bounded" · `backend/test/g28-safety.test.js` "lab output keeps the assistant interpretation and falls back to food advice only on a decline" · `backend/test/pdf-reader.test.js` "the chat reader sends report rows without personal rows and reads the tested person", "lab table and subject detection keep their row rules and stay linear on long rows" · `backend/integration-tests/chat.js` (ownership) · `backend/integration-tests/pdf-insights.js` "G28 stops excess owned PDF uploads before reading or creating a turn" | BE, SQL |

### Platform, integration and deployment

| Req | Requirement summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| FR-30 | Nine-table schema, migrations, ownership constraints, RLS and transactions | `backend/test/integration/schema.test.js` "the migration ledger matches the source checksums and all nine tables enforce RLS", "authenticated SQL reads see the correct user, plan, check-in and message rows for both identities", "real constraints reject duplicate accounts and plans and enforce check-in ownership", "a failed commit of an incomplete plan rolls back…" | SQL |
| FR-31 | Responsive navigation, accessible forms, loading, empty and error states | `tests/e2e/navigation.spec.js` "keyboard navigation focuses the main region when opening Calendar on a narrow viewport" · [`tests/browser/dashboard.spec.js`](../../../tests/browser/dashboard.spec.js) "loading and error messages are accessible without presenting empty data as a successful result" · `src/components/Dashboard.test.jsx` "a new user sees empty states without sample measurements or consumption cards" · Lighthouse accessibility audit (median 92) | E2E, BR, FE, LH |
| FR-32 | Changes appear in dependent views and assistant context | [`backend/test/integration/app-contract.test.js`](../../../backend/test/integration/app-contract.test.js) "one Express app shares persisted user state across backend modules" · `tests/e2e/dashboard.spec.js` "dashboard renders the owned API snapshot and refreshes it after check-in and browser reload" · `src/components/AccountDashboard.test.jsx` "refreshes chart history when the dashboard detects a newer measurement" | SQL, E2E, FE |
| FR-33 | CI/CD automates quality checks, tests and builds | Seven workflows under [`.github/workflows/`](../../../.github/workflows/) · [`tools/coverage/report.test.mjs`](../../../tools/coverage/report.test.mjs) · [`tests/productionBundle.test.js`](../../../tests/productionBundle.test.js) "the production bundle contains the integrated screens and no test, development or demo paths" · T02 deliberately failing test [run](https://github.com/musainanc/Healthora/actions/runs/44935917135) | CI |
| FR-34 | Release with migrations, secrets, HTTPS, health checks, sanitized logs, backups and rollback | [`backend/test/server.test.js`](../../../backend/test/server.test.js) "startup fails before listening when PORT, database or Firebase settings are missing", "the server shares an exact origin allowlist and defaults to verified database TLS" · [`backend/test/integration/readiness.test.js`](../../../backend/test/integration/readiness.test.js) "health stays available and readiness returns 503 when the SQL connection fails" · `src/services/apiClient.test.js` "rejects cleartext remote backends before accessing Firebase" · Backup, restore and rollback steps in the [release quality gate](../../testing/RELEASE_CHECKLIST.md) | BE, SQL, FE, release procedure |

## Non-functional requirements

| Req | Requirement summary | Verifying tests and results | Levels |
| --- | --- | --- | --- |
| NFR-01 | Non-AI REST p95 below 300 ms | NFT-01 · k6 staging baseline at `af1df8f` ([results](../non-func-tests/k6-staging-2026-11-29.md)): health 120 ms, dashboard 237 ms, calendar 137 ms, progress 139 ms p95, 0% HTTP failures · local ramp to 50 users ([results](../non-func-tests/k6-local-ramp-2026-11-29.md)) · [`tests/performance/config.test.js`](../../../tests/performance/config.test.js), [`tests/performance/k6.test.mjs`](../../../tests/performance/k6.test.mjs) | PERF |
| NFR-02 | 401 for bad credentials, identical 404 for absent and foreign resources, RLS isolation | NFT-02 · `backend/test/app-contract.test.js` "every account-bound route returns the same 404 for a verified UID without an account" · `backend/test/auth.test.js` · `backend/test/integration/schema.test.js` (RLS for both identities) · ownership suites in `backend/integration-tests/` · `backend/test/security/http-boundary.test.js` · penetration assessment | BE, SQL, SEC, PEN |
| NFR-03 | Logs and telemetry redact tokens and health data, including PDF text | NFT-03 · `backend/test/g28-safety.test.js` "Gemini failures log only model and status and return a safe error" · `backend/test/security/http-boundary.test.js` "invalid protected inputs produce JSON errors without reflecting submitted text or reaching resource queries" · `src/services/apiClient.test.js` "returns a sanitized error when Firebase cannot retrieve a token" · E2E failure artifacts redacted by [`tests/e2e/support/prepare-artifacts.py`](../../../tests/e2e/support/prepare-artifacts.py) | BE, SEC, FE |
| NFR-04 | AI failures and timeouts return FR-28 responses; UI stays responsive | NFT-04 · FR-28 tests · `src/components/AssistantChat.test.jsx` "a history request that stalls after a lost response is cancelled at the recovery deadline" · `tests/e2e/dashboard.spec.js` "a dashboard refresh failure and retry preserve the open assistant draft" | BE, SQL, FE, E2E |
| NFR-05 | Accessible interaction, readable feedback, responsive layouts | Lighthouse accessibility 92 (3 of 3 runs) · `tests/e2e/navigation.spec.js` keyboard and narrow-viewport navigation · `tests/browser/dashboard.spec.js` accessible loading and error messages · `tests/i18n.test.js` bilingual feedback | LH, E2E, BR, FE |
| NFR-06 | Unit and component tests, human code review, integrated regression | All suites run on every PR to `main` and on every push to `main` · reviewed PRs such as [#85](https://github.com/musainanc/Healthora/pull/85) and [#112](https://github.com/musainanc/Healthora/pull/112) | CI |
| NFR-07 | Reproducible migrations and configuration through version control and CI | `backend/test/integration/schema.test.js` (ledger checksums) · the SQL, E2E and security workflows build a fresh database with the real migration runner on every run | SQL, CI |
| NFR-08 | HTTPS, protected secrets, monitoring, health checks, backup, rollback and restore | `backend/test/server.test.js` (verified database TLS, required settings) · `src/services/apiClient.test.js` (cleartext rejection) · `backend/test/integration/readiness.test.js` · Gitleaks secret scan · release quality gate procedure | BE, SQL, FE, SEC, release procedure |
| NFR-09 | Retrieval and context preserve isolation, attribute genuine sources and stay educational | `backend/test/gemini-chat.test.js` · `backend/test/g28-safety.test.js` · `backend/integration-tests/chat.js` "G28 stores a localized refusal and preserves the active plan" · `backend/test/pdf-reader.test.js` (masking) · staging review with an approved model ([test plan](../../testing/TEST_PLAN.md#g28-ai-safety-evidence-for-t09)) | BE, SQL, manual review |

## Business rules

| Rule | Rule summary | Verifying tests | Levels |
| --- | --- | --- | --- |
| BR-01 | BMI = weight / height² from positive inputs | `backend/test/health-metrics.test.js` "H4 calculation for …" · `tests/dashboardGoals.test.js` "classifies the server BMI at each category boundary…" | BE, FE |
| BR-02 | Mifflin-St Jeor BMR with +5 / −161 adjustment and age from `birth_date` | `backend/test/health-metrics.test.js` "the 18-year BMR threshold uses Istanbul midnight", "a February 29 birthday advances on March 1…" | BE |
| BR-03 | Current weight ordered by `measured_at`, `created_at`, `id` descending | `backend/integration-tests/profile-weights.js` "H3 persists profiles and weight history with deterministic ordering…" | SQL |
| BR-04 | Goal change records start time and start weight; routine measurements leave them intact | `backend/integration-tests/profile-weights.js` "H4 saves goal metadata…" · `backend/test/integration/progress.test.js` "G22 … leaves adherence unchanged when weight changes" | SQL |
| BR-05 | `Europe/Istanbul` dates; `dayNumber = (calendarDaysSinceStart % 21) + 1` | `tests/calendar.test.js` · `backend/test/calendar.test.js` · `backend/integration-tests/plans.js` "G13 …" · `backend/test/integration/dashboard.test.js` "G23 … on day 22" · `backend/test/integration/check-ins.test.js` "G16 applies the new Istanbul date … at midnight" | FE, BE, SQL |
| BR-06 | Check-ins only for today's applicable plan, upsert on user and date | `backend/test/check-ins.test.js` · `backend/test/integration/check-ins.test.js` "G16 stores only today…", "G21 rejects stale plan and Istanbul date preconditions…" · `tests/e2e/calendar-check-ins.spec.js` | BE, SQL, E2E |
| BR-07 | Streak derived at read time across plan boundaries | `backend/test/integration/progress.test.js` "G22 reads an owned streak across plan versions and stops at the first No or missing day" · `backend/test/progress.test.js` | SQL, BE |
| BR-08 | Activation archives the previous active plan in the same transaction | `backend/integration-tests/plans.js` "G09 …" · `backend/test/plan-lifecycle.test.js` · `backend/test/integration/check-ins.test.js` "G16 serializes a check-in racing activation…" | SQL, BE |
| BR-09 | Exactly 21 days with at least one meal each; published content is immutable; missing nutrients stay `NULL` | `backend/test/plans.test.js` "plan save requires authentication and a complete 21-day proposal" · `backend/test/integration/schema.test.js` · `src/components/Dashboard.test.jsx` "calendar renders saved meal details and distinguishes unknown nutrition from zero" · `tests/browser/dashboard.spec.js` "the monthly calendar shows backend cycle days and preserves missing nutrition values" | BE, SQL, FE, BR |
| BR-10 | Identity only from the verified token; same 404 for absent and foreign resources | `backend/test/auth.test.js` "… ignore caller-supplied identities" · `backend/test/app-contract.test.js` "every account-bound route returns the same 404…" · `backend/integration-tests/auth.js` · [penetration checks PEN-04 to PEN-10](../non-func-tests/zap-2026-11-26/README.md#3-manual-checks-with-two-synthetic-accounts) | BE, SQL, PEN |
| BR-11 | AI output validated before it is shown or stored | `backend/test/plan-proposals.test.js` "plan previews validate provider output…" · `backend/test/g28-safety.test.js` "malformed decisions and unapproved source claims fail closed" · `backend/test/gemini-chat.test.js` | BE |
| BR-12 | PDF and extracted text are request-scoped; only the interpretation and disclaimer are kept | `backend/test/pdf-insights.test.js` "PDF uploads leave the process temporary directory empty…" · `backend/integration-tests/pdf-insights.js` "G27 … never stored" | BE, SQL |

## Acceptance scenario coverage

| Scenario | Requirements | Main executable evidence | Status |
| --- | --- | --- | --- |
| FT-01 Account and authentication | FR-01 to FR-03 | `src/App.test.jsx`, `backend/test/auth.test.js`, `backend/integration-tests/auth.js`, `tests/e2e/account.spec.js`, `tests/e2e/navigation.spec.js` | Covered |
| FT-02 Health profile | FR-04, FR-05 | `backend/integration-tests/profile-weights.js`, `tests/browser/onboarding.spec.js` | Covered |
| FT-03 Metabolic metrics | FR-06 to FR-08, FR-12 | `backend/test/health-metrics.test.js`, `backend/integration-tests/profile-weights.js` | Covered |
| FT-04 Weight goal | FR-09, FR-10 | `backend/integration-tests/profile-weights.js` "H4 …" | Covered |
| FT-05 Weight history, check-in and streak | FR-10 to FR-13 | `backend/test/integration/check-ins.test.js`, `backend/test/integration/progress.test.js`, `tests/e2e/calendar-check-ins.spec.js` | Covered |
| FT-06 21-day plan generation and management | FR-08, FR-14, FR-15, FR-17, FR-18 | `backend/integration-tests/plans.js`, `backend/test/plan-proposals.test.js`, `tests/e2e/nutrition-plans.spec.js` | Covered |
| FT-07 Cyclic calendar | FR-16 to FR-18 | `backend/integration-tests/plans.js` "G13 …", `tests/e2e/account.spec.js` | Covered |
| FT-08 Transient PDF interpretation | FR-19 to FR-22, FR-24, FR-26, FR-28, FR-29 | `backend/test/pdf-insights.test.js`, `backend/integration-tests/pdf-insights.js`, `tests/e2e/pdf-upload.spec.js` | Covered |
| FT-09 Wellness assistant | FR-23 to FR-29 | `backend/integration-tests/chat.js`, `backend/test/gemini-chat.test.js`, `tests/e2e/chat.spec.js` | Covered |
| NFT-01 Non-AI latency | NFR-01 | k6 staging baseline | Covered |
| NFT-02 Authentication and ownership isolation | NFR-02 | SEC and SQL suites, penetration assessment | Covered |
| NFT-03 Sensitive telemetry | NFR-03 | `backend/test/g28-safety.test.js`, `backend/test/security/http-boundary.test.js` | Covered |
| NFT-04 AI fallback and recovery | NFR-04, FR-28 | `backend/test/gemini-chat.test.js`, `backend/integration-tests/chat.js`, `tests/e2e/chat.spec.js` | Covered |

## Requirements coverage

Requirements coverage is the share of requirement IDs linked to at least one passing automated test that asserts the required behavior. Each requirement type is reported on its own and the types are not added together.

| Requirement type | IDs | Total | Covered by passing tests | Coverage |
| --- | --- | ---: | ---: | ---: |
| Functional requirements | FR-01 to FR-34 | 34 | 34 | 100% |
| Business rules | BR-01 to BR-12 | 12 | 12 | 100% |
| Non-functional requirements | NFR-01 to NFR-09 | 9 | 9 | 100% |

Use cases and acceptance scenarios are not further requirements. They group the requirements above into user journeys, so they are listed as a cross-check only:

| Cross-check | IDs | Scenarios with passing executable evidence |
| --- | --- | ---: |
| Use cases, through their functional scenarios | UC-01 to UC-09 (FT-01 to FT-09) | 9 of 9 |
| Non-functional acceptance scenarios | NFT-01 to NFT-04 | 4 of 4 |

Of the 34 functional requirements, 29 are verified at two or more test levels, for example a backend unit test plus a PostgreSQL or end-to-end test. The other five are verified at the level where the behavior lives: BMR formula (FR-07), disclaimer text (FR-21) and retrieval (FR-25) in backend unit tests, the schema (FR-30) in PostgreSQL, and CI itself (FR-33) by the workflows.

Three requirements also rely on non-automated evidence. FR-34 and NFR-08 combine automated configuration, TLS and readiness tests with the documented backup, restore and rollback procedure. NFR-09 combines automated safety tests with a staging review using an approved model. Code coverage is reported separately in [CODE_COVERAGE.md](CODE_COVERAGE.md).

## Test module index

Every test module in the repository and the requirements it verifies. "Definitions" counts `test(...)` and `it(...)` calls in the source. Parameterized tests (`test.each`, loops) expand to more executed cases, which is why the CI totals in the [level table](#test-levels) are higher. Results are from the `c7616ac` CI runs unless noted.

### Frontend (FE)

| Module | Definitions | Requirements | Result |
| --- | ---: | --- | --- |
| [`src/App.test.jsx`](../../../src/App.test.jsx) | 13 | FR-01, FR-02, FR-03 | Passed |
| [`src/components/AccountDashboard.test.jsx`](../../../src/components/AccountDashboard.test.jsx) | 7 | FR-05, FR-32, NFR-04 | Passed |
| [`src/components/AssistantChat.test.jsx`](../../../src/components/AssistantChat.test.jsx) | 18 | FR-23, FR-27, FR-28, NFR-03, NFR-04 | Passed |
| [`src/components/AssistantChatPdf.test.jsx`](../../../src/components/AssistantChatPdf.test.jsx) | 6 | FR-19 | Passed |
| [`src/components/auth/AccountSession.test.jsx`](../../../src/components/auth/AccountSession.test.jsx) | 3 | FR-04, FR-05, FR-31 | Passed |
| [`src/components/Dashboard.test.jsx`](../../../src/components/Dashboard.test.jsx) | 28 | FR-05, FR-08, FR-09, FR-12, FR-13, FR-16, FR-31, BR-09 | Passed |
| [`src/components/NutritionPlans.test.jsx`](../../../src/components/NutritionPlans.test.jsx) | 12 | FR-14, FR-15, FR-17, FR-18 | Passed |
| [`src/hooks/useApiRequest.test.js`](../../../src/hooks/useApiRequest.test.js) | 9 | FR-31, NFR-04 | Passed |
| [`src/services/accountProfile.test.js`](../../../src/services/accountProfile.test.js) | 3 | FR-04 | Passed |
| [`src/services/apiClient.test.js`](../../../src/services/apiClient.test.js) | 17 | FR-03, NFR-03, NFR-08 | Passed |
| [`src/services/authMessages.test.js`](../../../src/services/authMessages.test.js) | 2 | FR-02 | Passed |
| [`src/services/credentialFormat.test.js`](../../../src/services/credentialFormat.test.js) | 3 | FR-01, FR-02 | Passed (added in PR #122) |
| [`src/services/firebase.test.js`](../../../src/services/firebase.test.js) | 3 | FR-01 | Passed (added in PR #122) |
| [`src/services/viewSession.test.js`](../../../src/services/viewSession.test.js) | 5 | FR-02, FR-31 | Passed |
| [`tests/calendar.test.js`](../../../tests/calendar.test.js) | 5 | FR-13, FR-16, BR-05 | Passed |
| [`tests/dashboardGoals.test.js`](../../../tests/dashboardGoals.test.js) | 3 | FR-06, FR-11, BR-01 | Passed |
| [`tests/dashboardNavigation.test.js`](../../../tests/dashboardNavigation.test.js) | 2 | FR-09, FR-31 | Passed |
| [`tests/functional.test.js`](../../../tests/functional.test.js) | 2 | FR-01 (FT-01) | Passed |
| [`tests/i18n.test.js`](../../../tests/i18n.test.js) | 9 | FR-02, FR-31, NFR-05 | Passed |
| [`tests/productionBundle.test.js`](../../../tests/productionBundle.test.js) | 2 | FR-33, FR-34 | Passed |

### Backend unit and security (BE, SEC)

| Module | Definitions | Requirements | Result |
| --- | ---: | --- | --- |
| [`backend/test/ai-rate-limit.test.js`](../../../backend/test/ai-rate-limit.test.js) | 2 | FR-29, NFR-02 | Passed |
| [`backend/test/ai-reliability.test.js`](../../../backend/test/ai-reliability.test.js) | 11 | FR-14, FR-25, FR-28, NFR-04 | Passed |
| [`backend/test/app-contract.test.js`](../../../backend/test/app-contract.test.js) | 8 | FR-03, NFR-02, BR-10 | Passed |
| [`backend/test/auth.test.js`](../../../backend/test/auth.test.js) | 6 | FR-01, FR-03, BR-10 | Passed |
| [`backend/test/calendar.test.js`](../../../backend/test/calendar.test.js) | 1 | FR-16, BR-05 | Passed |
| [`backend/test/chat-context.test.js`](../../../backend/test/chat-context.test.js) | 4 | FR-08, FR-24 | Passed |
| [`backend/test/chat.test.js`](../../../backend/test/chat.test.js) | 2 | FR-03, FR-23 | Passed |
| [`backend/test/check-ins.test.js`](../../../backend/test/check-ins.test.js) | 2 | FR-13, BR-06 | Passed |
| [`backend/test/dashboard.test.js`](../../../backend/test/dashboard.test.js) | 4 | FR-32, NFR-03 | Passed |
| [`backend/test/g28-safety.test.js`](../../../backend/test/g28-safety.test.js) | 7 | FR-21, FR-26, NFR-03, NFR-09, BR-11 | Passed |
| [`backend/test/gemini-chat.test.js`](../../../backend/test/gemini-chat.test.js) | 6 | FR-24, FR-25, FR-26, FR-28 | Passed |
| [`backend/test/gemini-models.test.js`](../../../backend/test/gemini-models.test.js) | 4 | FR-28, NFR-04 | Passed |
| [`backend/test/health-metrics.test.js`](../../../backend/test/health-metrics.test.js) | 3 | FR-06, FR-07, BR-01, BR-02 | Passed |
| [`backend/test/local-test-database.test.js`](../../../backend/test/local-test-database.test.js) | 3 | NFR-07 (test isolation guard) | Passed |
| [`backend/test/lab-food-options.test.js`](../../../backend/test/lab-food-options.test.js) | 8 | FR-21, FR-29, BR-11 | Passed |
| [`backend/test/nutrition-targets.test.js`](../../../backend/test/nutrition-targets.test.js) | 6 | FR-14, FR-24 | Passed |
| [`backend/test/pdf-insights.test.js`](../../../backend/test/pdf-insights.test.js) | 14 | FR-19, FR-20, FR-21, FR-22, BR-12 | Passed |
| [`backend/test/pdf-reader.test.js`](../../../backend/test/pdf-reader.test.js) | 18 | FR-21, FR-29 | Passed |
| [`backend/test/plan-lifecycle.test.js`](../../../backend/test/plan-lifecycle.test.js) | 2 | FR-17, FR-18, BR-08 | Passed |
| [`backend/test/plan-nutrition-accuracy.test.js`](../../../backend/test/plan-nutrition-accuracy.test.js) | 6 | FR-14, BR-11 | Passed |
| [`backend/test/plan-proposals.test.js`](../../../backend/test/plan-proposals.test.js) | 6 | FR-14, BR-11 | Passed |
| [`backend/test/plan-rename.test.js`](../../../backend/test/plan-rename.test.js) | 1 | FR-18, BR-09 | Passed |
| [`backend/test/plans.test.js`](../../../backend/test/plans.test.js) | 3 | FR-15, BR-09 | Passed |
| [`backend/test/profile-weights.test.js`](../../../backend/test/profile-weights.test.js) | 3 | FR-04, FR-11, BR-10 | Passed |
| [`backend/test/progress.test.js`](../../../backend/test/progress.test.js) | 3 | FR-10, BR-07 | Passed |
| [`backend/test/server.test.js`](../../../backend/test/server.test.js) | 5 | FR-34, NFR-08 | Passed |
| [`backend/test/security/http-boundary.test.js`](../../../backend/test/security/http-boundary.test.js) | 3 | FR-03, NFR-02, NFR-03 | Passed |

### PostgreSQL integration (SQL)

| Module | Definitions | Requirements | Result |
| --- | ---: | --- | --- |
| [`backend/test/integration/app-contract.test.js`](../../../backend/test/integration/app-contract.test.js) | 1 | FR-32 | Passed |
| [`backend/test/integration/check-ins.test.js`](../../../backend/test/integration/check-ins.test.js) | 6 | FR-13, FR-17, BR-05, BR-06, BR-08 | Passed |
| [`backend/test/integration/dashboard.test.js`](../../../backend/test/integration/dashboard.test.js) | 2 | FR-16, FR-32, BR-05 | Passed |
| [`backend/test/integration/progress.test.js`](../../../backend/test/integration/progress.test.js) | 2 | FR-10, FR-13, BR-04, BR-07 | Passed |
| [`backend/test/integration/readiness.test.js`](../../../backend/test/integration/readiness.test.js) | 2 | FR-34, NFR-08 | Passed |
| [`backend/test/integration/schema.test.js`](../../../backend/test/integration/schema.test.js) | 5 | FR-15, FR-30, NFR-02, NFR-07, BR-09 | Passed |
| [`backend/integration-tests/auth.js`](../../../backend/integration-tests/auth.js) | 1 | FR-01, BR-10 | Passed |
| [`backend/integration-tests/chat.js`](../../../backend/integration-tests/chat.js) | 13 | FR-23 to FR-29, NFR-09 | Passed |
| [`backend/integration-tests/pdf-insights.js`](../../../backend/integration-tests/pdf-insights.js) | 3 | FR-19, FR-20, FR-22, BR-12 | Passed |
| [`backend/integration-tests/plans.js`](../../../backend/integration-tests/plans.js) | 5 | FR-14 to FR-18, BR-05, BR-08 | Passed |
| [`backend/integration-tests/profile-weights.js`](../../../backend/integration-tests/profile-weights.js) | 2 | FR-04, FR-06, FR-09, FR-11, FR-12, BR-03, BR-04 | Passed |

### Browser and end-to-end (BR, E2E)

| Module | Definitions | Requirements | Result |
| --- | ---: | --- | --- |
| [`tests/browser/dashboard.spec.js`](../../../tests/browser/dashboard.spec.js) | 8 | FR-05, FR-16, FR-31, BR-09 | Passed |
| [`tests/browser/onboarding.spec.js`](../../../tests/browser/onboarding.spec.js) | 4 | FR-04, FR-05, FR-09, FR-11 | Passed |
| [`tests/e2e/account.spec.js`](../../../tests/e2e/account.spec.js) | 5 | FR-01, FR-03, FR-04, FR-16, FR-18, FR-23 | Passed |
| [`tests/e2e/calendar-check-ins.spec.js`](../../../tests/e2e/calendar-check-ins.spec.js) | 1 | FR-13, BR-06 | Passed |
| [`tests/e2e/chat.spec.js`](../../../tests/e2e/chat.spec.js) | 2 | FR-27, FR-28 | Passed |
| [`tests/e2e/dashboard.spec.js`](../../../tests/e2e/dashboard.spec.js) | 5 | FR-12, FR-32, NFR-04 | Passed |
| [`tests/e2e/navigation.spec.js`](../../../tests/e2e/navigation.spec.js) | 6 | FR-02, FR-31, NFR-05 | Passed |
| [`tests/e2e/nutrition-plans.spec.js`](../../../tests/e2e/nutrition-plans.spec.js) | 2 | FR-14, FR-15, FR-17 | Passed |
| [`tests/e2e/pdf-upload.spec.js`](../../../tests/e2e/pdf-upload.spec.js) | 3 | FR-19, FR-22 | Passed |
| [`tests/e2e/security-headers.spec.js`](../../../tests/e2e/security-headers.spec.js) | 1 | FR-34, NFR-08 (production security headers) | Passed (added in this PR) |

### Performance and tooling

| Module | Definitions | Requirements | Result |
| --- | ---: | --- | --- |
| [`tests/performance/config.test.js`](../../../tests/performance/config.test.js) | 4 | NFR-01 | Passed |
| [`tests/performance/k6.test.mjs`](../../../tests/performance/k6.test.mjs) | 1 | NFR-01 | Passed |
| [`tools/coverage/report.test.mjs`](../../../tools/coverage/report.test.mjs) | 3 | FR-33 | Passed |

This branch has 71 test modules with 380 test definitions in source: the 68 modules on `main` at `c7616ac` and three added later: `src/services/firebase.test.js` and `src/services/credentialFormat.test.js` in PR #122, and `tests/e2e/security-headers.spec.js` in this PR. Shared helpers without tests, such as `backend/integration-tests/account-fixture.js`, are not counted. The requirement-ID validator `tests/validate_requirements.py` checks documents, not code, and is listed in the [test plan](../../testing/TEST_PLAN.md).

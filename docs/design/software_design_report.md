# Healthora Software Design Report

| Field | Value |
|---|---|
| Version / date | 1.1 / 15 November 2026 |
| Status | Proposed implementation design for team review |
| Baseline | Requirements v1.2 with analysis reconciliation; US-01 through US-10 |
| Scope | Architecture, static models, dynamic models and quality decisions |

## 1. Purpose and implementation status

This design translates the [requirements](../requirement_specification_report.md), [user stories](../user_stories.md) and [analysis report](../analysis/requirement_analysis_report.md) into implementable responsibilities and contracts. This checkout contains documentation, a standalone UI mockup and specification tests; it does not contain a complete React/Express application, database migrations or a configured integration-test harness. Classes, ports, endpoints marked proposed, and operational tooling below are design commitments for review, not claims about running code. Existing analysis artifacts are retained as the historical conceptual baseline.

## 2. Architectural model and designated interfaces

The [component architecture](arch/components.puml) specifies a React client and an Express modular monolith. A single backend deployment keeps cross-feature transactions and development operations manageable for the course project. Internal modules separate health calculations, nutrition/progress, blood records and assistant orchestration. The inference service and knowledge index remain replaceable dependencies behind ports. Splitting every feature into a separately deployed service would add operational and consistency costs without demonstrated load requirements.

| Interface | Caller and receiver | Contract and responsibility |
|---|---|---|
| Identity SDK | Browser -> Firebase | Register/sign in/sign out; Firebase handles credentials and issues ID tokens over TLS |
| HTTPS JSON REST | Browser -> Express | Bearer token on protected calls; validated DTOs; stable error codes; server-derived owner |
| Token verification | AuthMiddleware -> Firebase verification facilities | Verify token signature, validity and project audience; map verified UID to unique application user |
| Application ports | Controllers -> services | Pass Principal and validated input, never trust a submitted owner ID |
| Repository and unit of work | Services -> PostgreSQL adapter | Owner-scoped reads/writes, parameterized SQL and atomic changes |
| RetrievalGateway | Assistant -> knowledge index | Bounded search returning approved passages, corpus versions and source metadata |
| LLMGateway | Assistant -> inference service | Bounded context, deadline, validated response; external credentials remain server-side |
| Ingestion | Controlled job -> vector index | Reviewed corpus only; versioned chunk/embedding ingestion; no public administrator UI implied |

The browser cannot read the application database or call the model with server credentials. Private user data resides in PostgreSQL; the knowledge index contains approved reference material rather than user health records. ContextBuilder reads only the authenticated user's records and supplies the minimum scope needed by a request. Embedding model, vector implementation, exact Gemma/Qwen model and cloud provider remain open, as in ARC-05/06.

### 2.1 Request and error contracts

Existing specification paths include `PUT /api/users/profile`, `GET /api/health-metrics/metrics` and `POST /api/nutrition/meals`. Sequence messages for other commands specify behavior without declaring an existing API. A subsequent OpenAPI contract should settle those routes and DTOs before implementation. Responses use 400 for malformed input, 422 for unsupported domain values, 401 for missing/invalid authentication, 403 for denied ownership, 409 for stale versions/concurrent changes, 429 for rate limits and 503 for unavailable dependencies. Error bodies should contain an error code, safe message, field errors where applicable and a correlation ID, never raw SQL or prompt contents.

FT-01 currently expects `POST /api/auth/register` to return HTTP 201 with `userId` and `token`. The diagrams propose Firebase SDK authentication followed by idempotent application bootstrap. To preserve FT-01, implement a compatibility registration facade delegating identity creation/sign-in to Firebase and returning the same fields; never store the password in PostgreSQL or logs. Both paths must converge on the unique Firebase UID mapping. A failed application bootstrap can be retried safely after Firebase identity creation. The team must approve this contract choice before changing FT-01; the existing test is not silently rewritten by this design. Sign-out ends the client session; immediate invalidation of previously issued tokens requires an explicit revocation policy and backend enforcement decision.

## 3. Static design

The [persistent domain model](class/domain.puml) supplies attributes, cardinalities and proposed constraints. The [application class model](class/services.puml) supplies operations, dependencies and replaceable ports. These extend rather than overwrite the partial [analysis domain model](../analysis/data/domain-model.puml).

| Area | Proposed responsibility and persistence rule |
|---|---|
| Identity and profile | Unique `firebaseUid` links User to Firebase. HealthProfile is optional until setup. Profile version supports optimistic concurrency. `displayName` is collected separately; never infer it from credentials. |
| Age and weight | Keep input `ageYears` with `ageRecordedOn` while the existing API accepts age. Never infer an exact birth date. Weight is a dated WeightMeasurement; profile update writes the profile and measurement atomically and returns the story-compatible current-weight view. Age refresh policy remains open. |
| Metrics and goals | MetricsService is deterministic and does not ask the LLM to calculate BMI/BMR. One active WeightGoal per user is enforced by a partial unique constraint and a transactional goal transition. Formula/configuration versions accompany targets. |
| Daily calorie targets | DailyTarget is unique per user/local date and preserves the applicable target. Proposed policy: goal changes affect today and future dates; historical targets stay fixed. Show unavailable when a historical target is absent, rather than applying today's target retroactively. |
| Actual nutrition | MealEntry owns explicit nutrient amounts and units, and a version for edit/delete concurrency. Daily summaries aggregate committed actual logs. PlannedMeal is separate and never increases consumed calories. Missing micronutrient data is unknown, not zero. |
| Progress | Derive streaks from distinct qualifying meal/weight local dates. Viewing the dashboard cannot increment a counter. ProgressTracker retains the analysis title/start/end fields as optional descriptive metadata; no tracker CRUD is required by the baseline. WeightMeasurement stores the original localDate as well as its instant. |
| Blood results | BloodResult retains the selected unit-compatible ReferenceInterval identity/version and evaluated flag. Reference intervals have provenance and require reviewed configuration; story examples are test fixtures, not approved reference data. Intake units remain distinct from blood concentration units. |
| Diet plans | Save exactly 21 unique week/weekday combinations and at least one planned meal per day in one transaction. Keep prior plans. Optional goal linkage captures the generation context. Generation requires an explicit user request. |

All private records require an owner foreign key. Foreign keys, positive quantity/height checks, valid enums and uniqueness belong in migrations as well as service validation. Private-record repository queries require an owner; record IDs alone are insufficient. Identity bootstrap uses a verified Firebase UID, while public biomarker/reference configuration is not user-owned. Transactions roll back entirely on failure. Do not cascade deletion of a historical reference version that a saved result uses. Account deletion/retention policy remains to be agreed.

For plan dates, propose that `dayOfWeek` means the actual weekday: week 1 is the seven days starting at `startDate`, and each weekday maps to its first occurrence in that block; later weeks add seven days. This resolves arbitrary non-Monday starts without inventing repeated days. The mapping requires team approval. Plan generation validates structure before persistence; failed/partial generation saves no complete plan.

## 4. Dynamic design and coverage

There are ten numbered use cases and ten corresponding stories in the baseline. The seven sequence files model all ten: **10 / 10 = 100%**, exceeding the required 30% (three use cases). Coverage means the main interaction and meaningful alternatives are modeled; it does not mean acceptance testing has passed. Supporting diet planning and ingestion processes are not counted as additional numbered use cases.

| Use case / story | Sequence model | Important behavior and alternatives |
|---|---|---|
| UC-01 / US-01 | [Account/profile](sequence/uc-01-02-account-profile.puml) | Firebase SDK and FT-01 facade registration, service-mediated UID bootstrap, invalid credentials and explicit client logout |
| UC-02 / US-02 | [Account/profile](sequence/uc-01-02-account-profile.puml) | Validated atomic profile/weight update; stale version |
| UC-03 / US-03 | [Metrics/goal](sequence/uc-03-04-metrics-goal.puml) | Owned profile inputs, deterministic calculations, missing input |
| UC-04 / US-04 | [Metrics/goal](sequence/uc-03-04-metrics-goal.puml) | Active-goal transition, version checks, commit/rollback |
| UC-05 / US-05 | [Progress/nutrition](sequence/uc-05-07-progress-nutrition.puml) | Dated weight, trend, derived streak, repeated-day deduplication |
| UC-06 / US-06 | [Progress/nutrition](sequence/uc-05-07-progress-nutrition.puml) | Meal create/edit/delete transactions, owner/version checks, moved-date totals, nutrient overview and rejected input |
| UC-07 / US-07 | [Progress/nutrition](sequence/uc-05-07-progress-nutrition.puml) | Owned date filter, empty day, absent target |
| UC-08 / US-08 | [Blood](sequence/uc-08-09-blood.puml) | Compatible reference, stored flag/provenance, rejected unit and owned biomarker history |
| UC-09 / US-09 | [Blood](sequence/uc-08-09-blood.puml) | Ownership before explanation, mandatory disclaimer, AI fallback |
| UC-10 / US-10 | [Assistant](sequence/uc-10-assistant.puml) | Scoped context, retrieval, budget checks, deadline/503 and fallback |

All protected controllers verify authentication before service execution. Ownership checks occur on every repository operation, including context assembly. The blood explanation reference frame uses the same assistant pipeline with a result-scoped context rather than the entire health history. Exact inference deadline, context limits and retry limits are configuration decisions still awaiting measurement; there is no unbounded retry loop.

### 4.1 Supporting flows and layer consistency

[BP-11](sequence/bp-11-diet-plan.puml) models explicit generation, review/discard, validation, atomic save and owned retrieval of three-week plans (FR-17, FR-27–30). [BP-12](sequence/bp-12-ingestion.puml) models approval, embedding, staged publication and failure without replacing the previous corpus (FR-25, FR-29). These supporting processes are additional to UC-01–10.

Every protected REST request passes AuthMiddleware before its controller dispatches to a named service. AuthMiddleware uses IdentityGateway and AccountService to map a verified UID; AccountService alone bootstraps application users through the repository. The FT-01 public registration facade delegates credentials to IdentityGateway through AccountService. No controller accesses PostgreSQL or repository ports directly. Sequence PostgresRepository lifelines represent the adapter implementing IUserRepository and IUnitOfWork; BEGIN/COMMIT messages are shorthand for the service's unit-of-work transaction, not SQL in controllers. Domain entities describe data relationships, while services describe executable dependencies.

GoalService calls MetricsService; BloodService and DietPlanService call AssistantService; AssistantService calls ContextBuilder, RetrievalGateway and LLMGateway. ContextBuilder alone reads assistant context through IUserRepository. Architecture and application classes show these same edges. Ingestion is an internal job calling IngestionService and its embedding/index ports, outside the public REST request path.

Meal changes require ownership and expected version. An edit that moves a meal recalculates both dates; deletion removes its nutrient children atomically. Progress is derived from current committed logs, so deletion can remove a qualifying streak date. Calendar and progress views refresh after mutations. Micronutrient summaries aggregate compatible intake units and preserve missing-data indicators; blood trends retain original concentration units and reference provenance.

The domain model represents request-scoped conversation data through ConversationContext and AssistantAnswer, and retrieval provenance through versioned KnowledgeSource, CorpusVersion and KnowledgePassage. Conversation data is transient; persistent conversation history is outside the defined storage contract. Only published corpus versions are searchable; incomplete versions remain invisible. DietPlan retains its name and optional owned goal association. Reference applicability configuration remains an implementation decision.

## 5. Design decisions for non-functional requirements

The table distinguishes proposed controls/tools from verified results. This checkout has no configured backend pipeline, load environment or deployed service; none of the quality targets below has been demonstrated by these diagrams.

| Decision / requirements | Design and tradeoff | Tools and how they will handle verification |
|---|---|---|
| DD-01: Performance, NFR-01 / NFT-01 | Keep core requests independent of AI. Index `(user_id, local_date)` for meals and `(user_id, measured_at)` for weights; bound date ranges, paginate histories and pool connections. Favor measured queries over premature summary caches, avoiding cache invalidation on edits. | Proposed k6 load scripts measure non-AI p95 against the baseline **below 300 ms** target. Record concurrency, duration, dataset, hardware, warmup and network boundary before interpreting results. PostgreSQL `EXPLAIN ANALYZE` identifies slow filters/aggregations. No benchmark has run. |
| DD-02: Authentication/isolation, NFR-02 / NFT-02 | Firebase verifies identity; Principal controls ownership; browser IDs never override it. Central middleware and owner-required repository ports reduce missed checks, but require negative tests on every route. | Proposed Firebase emulator plus Jest/Supertest integration tests exercise expired/invalid tokens and user A reading/updating user B's IDs, including assistant context and blood explanation. Parameterized SQL handles query values. Staging penetration checks and SonarQube analysis complement manual review; they do not prove isolation alone. |
| DD-03: Privacy, NFR-03 / NFT-03 | Allowlist structured log fields: correlation ID, route template, status, duration and safe error code. Exclude tokens, credentials, health payloads, questions, generated text and raw SQL parameters. Less diagnostic detail is accepted to reduce disclosure. | Proposed structured logger redaction and captured-log tests inject synthetic sentinel health/token values through success and failure paths and assert absence in logs/traces. Review monitoring/export configuration too. Use synthetic data for development/AI-assisted reviews. |
| DD-04: AI resilience, NFR-04 / NFT-04 | Adapter deadlines, finite output/context limits, disabled automatic infinite retry and UI loading cleanup isolate inference failures. Invalid output returns fallback. Core tracking remains usable during AI outage. | Proposed fake LLM/retrieval adapters inject timeout, 503, malformed output and retrieval failure. Jest/Supertest verifies stable errors; Playwright verifies loading ends, retry appears and meal logging still works. Timeout values must be chosen against measured staging behavior. |
| DD-05: Usability/accessibility, NFR-05 | Reusable labeled controls, keyboard navigation, visible focus, readable errors and responsive layouts. Flags include text, not color alone. | Proposed Playwright keyboard/mobile viewport checks, axe-core scans and manual keyboard/screen-reader review of key forms. Formal conformance level remains open; automated scans alone are insufficient. |
| DD-06: Maintainability, NFR-06 | Modular services depend on repository/inference ports. Formula and policy logic stays deterministic. DTOs isolate persistence shapes. Interfaces add code but make unit tests independent of Firebase/model uptime. | Proposed ESLint/TypeScript checks, Jest unit tests for formulas/interval boundaries/date rules, implementation-backed FT-01-10 integration harness and human PR review. Existing `tests/functional.test.js` is a specification requiring that harness; it cannot substantiate a passing implementation today. SonarQube supports code/security review, with quality-gate thresholds still to be agreed. |
| DD-07: Reproducibility, NFR-07 | Version SQL migrations, configuration schema, dependency lockfile and model/prompt/corpus versions. Separate staging and production configuration. | Proposed GitHub Actions runs lint, type checks, unit/integration tests, build and diagram rendering before release. Apply migrations to an empty PostgreSQL instance and upgrade a seeded previous version. Archive artifacts and version identifiers. No workflow is supplied by this design deliverable. |
| DD-08: Operations, NFR-08 | HTTPS terminates at the hosting boundary; server secrets use the hosting secret store. Liveness checks process health; readiness checks the core database without making optional AI availability gate all tracking. Encrypted backups and restore drills protect persistence. | Proposed hosting metrics/alerts track API errors/latency and AI failures without payloads. Staging smoke tests check HTTPS, secret absence in client bundles and readiness. Restore a backup to isolated staging and verify records; rehearse app rollback with schema compatibility. Provider, RPO/RTO and retention require team selection. |
| DD-09: AI relevance/safety, NFR-09 | Only reviewed corpus passages enter retrieval; treat them as data. Bound personal context, preserve source IDs and validate structured food quantities/energy before making calorie-limit claims. Plain free text alone cannot prove the 220 kcal fixture. Reject unverifiable/excess suggestions with a safe fallback. | Proposed versioned evaluation fixtures check retrieval relevance, source provenance, cross-user sentinel leakage, missing-context behavior, prompt injection and non-diagnostic disclaimers. Include FT-10's 220 kcal remaining case and unit/portion edge cases. Human reviewers evaluate educational safety; model/prompt changes rerun the same suite. |

### 5.1 Consistency and date policy

Use a stored user IANA time zone for calendar dates; retain instants for measurement/audit ordering. Proposed streak policy follows the analysis: distinct qualifying local dates count once, and a missed full local day resets the active streak. Daylight-saving transitions use calendar dates rather than fixed 24-hour subtraction. Time-zone changes must not silently rewrite previously stored local log dates. Future-dated qualifying logs and backdated edits need explicit acceptance fixtures before release.

Goal changes serialize per user, recheck calculation input versions and enforce a database uniqueness constraint. Profile updates use optimistic concurrency. A failure never returns success before commit. Repeated client submissions remain a risk until mutation idempotency keys and their retention are specified; UI button disabling alone is not a consistency guarantee.

## 6. Open decisions and implementation handoff

1. Confirm Firebase registration facade versus a reviewed FT-01 contract revision; define logout/revocation expectations.
2. Approve age storage/refresh, gender/formula handling, activity multipliers, goal adjustments and BMI classification configuration. Preserve the current acceptance fixtures without treating them as a complete policy.
3. Approve daily-target history, user time-zone changes, backdated edits and diet-plan weekday mapping.
4. Select reviewed biomarker reference sources, supported units and applicability rules; never substitute unmatched intervals.
5. Select model, vector store, embedding model, inference budgets, corpus approval process and personal-data processing arrangements.
6. Define remaining REST DTOs/routes in OpenAPI, migration details, deletion/retention, idempotency and plan/status validation.
7. Select hosting, backup/recovery targets, concrete CI quality gates and reproducible performance conditions.

These are implementation blockers for the affected functionality rather than omissions from scope. The design adds no friendship, wearable integration, diagnostic service or administrator-facing product module.

## 7. Artifact maintenance and verification

All ten diagrams are delivered as editable PlantUML, rendered SVG and rendered PNG. The images below are embedded locally so this report is readable without a PlantUML extension. A raw .puml link opens source; it is not a rendered diagram.

Regenerate with a local PlantUML 1.2026.2 JAR (Java required):

```powershell
node docs/design/render_design.cjs <path-to-plantuml.jar>
node docs/design/verify_design.cjs
```

Class/component sources select PlantUML's bundled Smetana layout engine, so Graphviz is not required. Rendering sends no sources to a public service. The verifier checks rendered artifacts, embedded image links, service dependencies, controller boundaries and flow coverage; it is not an application acceptance test. SVG/PNG rendering completed with PlantUML 1.2026.2. Runtime quality targets still require an implementation.

### arch/components

![arch/components](arch/components.png)

[Vector image](arch/components.svg) · [Editable source](arch/components.puml)

### class/domain

![class/domain](class/domain.png)

[Vector image](class/domain.svg) · [Editable source](class/domain.puml)

### class/services

![class/services](class/services.png)

[Vector image](class/services.svg) · [Editable source](class/services.puml)

### sequence/bp-11-diet-plan

![sequence/bp-11-diet-plan](sequence/bp-11-diet-plan.png)

[Vector image](sequence/bp-11-diet-plan.svg) · [Editable source](sequence/bp-11-diet-plan.puml)

### sequence/bp-12-ingestion

![sequence/bp-12-ingestion](sequence/bp-12-ingestion.png)

[Vector image](sequence/bp-12-ingestion.svg) · [Editable source](sequence/bp-12-ingestion.puml)

### sequence/uc-01-02-account-profile

![sequence/uc-01-02-account-profile](sequence/uc-01-02-account-profile.png)

[Vector image](sequence/uc-01-02-account-profile.svg) · [Editable source](sequence/uc-01-02-account-profile.puml)

### sequence/uc-03-04-metrics-goal

![sequence/uc-03-04-metrics-goal](sequence/uc-03-04-metrics-goal.png)

[Vector image](sequence/uc-03-04-metrics-goal.svg) · [Editable source](sequence/uc-03-04-metrics-goal.puml)

### sequence/uc-05-07-progress-nutrition

![sequence/uc-05-07-progress-nutrition](sequence/uc-05-07-progress-nutrition.png)

[Vector image](sequence/uc-05-07-progress-nutrition.svg) · [Editable source](sequence/uc-05-07-progress-nutrition.puml)

### sequence/uc-08-09-blood

![sequence/uc-08-09-blood](sequence/uc-08-09-blood.png)

[Vector image](sequence/uc-08-09-blood.svg) · [Editable source](sequence/uc-08-09-blood.puml)

### sequence/uc-10-assistant

![sequence/uc-10-assistant](sequence/uc-10-assistant.png)

[Vector image](sequence/uc-10-assistant.svg) · [Editable source](sequence/uc-10-assistant.puml)

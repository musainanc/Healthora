# Healthora - Requirement Analysis Report

| Document field | Value |
|---|---|
| Version | 2.0 |
| Date | 19 November 2026 |
| Baseline | Requirement Specification Report v2.0 & Revision 2 Data Model |
| Status | Revision 2 analysis baseline aligned with confirmed 9-table schema and behavioral models |

## 1. Purpose, scope and evidence

This report connects Healthora's requirements to execution flows, persistent data and acceptance checks. It covers nine use cases (UC-01–UC-09) and one supporting pipeline (BP-10). Healthora supports personal wellness tracking, cyclic nutrition planning and educational assistance. Clinical diagnosis, treatment and laboratory integration are outside the product scope.

The Version 2.0 specification defines the FR, NFR, BR and UC identifiers. The user stories and test specifications define the expected outcomes and acceptance scenarios. [Requirement specification](../diagrams/requirement_specification_report.md) · [User stories](../diagrams/user_stories.md) · [System use cases](../diagrams/healthora-use-cases.puml) · [Assistant use cases](../diagrams/healthora-assistant-use-cases.puml) · [Test specifications](../diagrams/test_specifications.md)

The confirmed nine-table PostgreSQL schema is represented by the conceptual domain model, physical/logical E-R diagram and E-R notes. The backend contracts define data ownership, business rules, API conventions and the external AI boundary. [Domain model](data/domain-model.puml) · [E-R diagram](data/er-diagram.puml) · [E-R notes](data/er-diagram-notes.md) · [Backend data model](../backend/DATA_MODEL.md) · [Backend decisions](../backend/DECISIONS.md) · [API contract](../backend/API_CONTRACT.md) · [AI contract](../backend/AI_CONTRACT.md)

The behavior catalogue describes each action sequence and failure outcome. The DFDs show the data exchanged across system and process boundaries. [Behavior catalogue](behavior/README.md) · [Data-flow diagrams](behavior/dfd.md)

## 2. Behavioral modeling choice and system boundaries

The PlantUML activity diagrams capture action order, decisions and error paths. The logical DFDs add a context view (process 0) and a balanced Level 1 decomposition. They show external entities, five processes, named data exchanges and five logical stores. [DFD source and traceability](behavior/dfd.md) · [Context SVG](behavior/dfd-context.svg) · [Level 1 SVG](behavior/dfd-level-1.svg)

UC-01 covers Firebase registration, sign-in, protected request verification and sign-out. UC-02–UC-09 require an authenticated caller and ownership checks on resolved records. Express resolves caller identity from a verified Firebase ID token. BP-10 is a supporting operation that ingests approved sources into the external AI/RAG retrieval index.

| Store | Logical data | Location |
|---|---|---|
| D1 | Users, profiles and weight goals | `app_users`, `user_profiles` |
| D2 | Weight measurements | `weight_measurements` |
| D3 | 21-day cyclic plans and check-ins | `nutrition_plans`, `plan_days`, `plan_meals`, `plan_check_ins` |
| D4 | Assistant conversations and messages | `ai_conversations`, `ai_messages` |
| D5 | Approved knowledge retrieval index | External AI/RAG service |

D1–D4 group the nine Healthora PostgreSQL tables. Firebase Authentication, the AI/RAG service that hosts D5, and approved knowledge sources cross the application boundary. Express validates inputs before writing and validates AI output before presenting a proposal or storing generated content. A failed aggregate write rolls back and returns an error.

## 3. Requirement-to-behavior-to-data traceability

UC, US and FT numbers correspond for UC-01–UC-09. BP-10 is the supporting ingestion flow for retrieval and context quality under ARC-06 and NFR-09. [Activity diagrams and traceability](behavior/README.md)

| Model | Requirements | Data dependency | Verification |
|---|---|---|---|
| [UC-01 — Account & Authentication](behavior/uc-01-authentication.puml) | FR-01–03 | `app_users` (`firebase_uid`) | FT-01; NFT-02 |
| [UC-02 — Health Profile](behavior/uc-02-profile.puml) | FR-04–05, FR-32 | `user_profiles` | FT-02 |
| [UC-03 — Metabolic Metrics](behavior/uc-03-metrics.puml) | FR-06–08, FR-12 | `user_profiles`, `weight_measurements` for on-demand BMI and Mifflin-St Jeor BMR | FT-03 |
| [UC-04 — Weight Goal](behavior/uc-04-weight-goal.puml) | FR-09–10, FR-32 | Active goal fields in `user_profiles` | FT-04 |
| [UC-05 — Weight History, Daily Adherence Check-in & Dynamic Streak](behavior/uc-05-progress.puml) | FR-10–13 | `weight_measurements`, `plan_check_ins` for a read-time streak | FT-05 |
| [UC-06 — 21-Day Cyclic Diet Plan Generation & Management](behavior/uc-06-diet-plan.puml) | FR-08, FR-14–15, FR-17–18 | `nutrition_plans`, `plan_days`, `plan_meals` | FT-06 |
| [UC-07 — Cyclic Diet Calendar](behavior/uc-07-calendar.puml) | FR-16–18 | `nutrition_plans`, `plan_days`, `plan_meals` for 21-day cycle mapping | FT-07 |
| [UC-08 — Transient Blood-Test PDF Interpretation](behavior/uc-08-blood-pdf-insight.puml) | FR-19–22, FR-24, FR-26, FR-28–29 | `ai_conversations`, `ai_messages` with request-scoped extraction and zero PDF retention | FT-08; NFT-02–04 |
| [UC-09 — Conversational Wellness & Nutrition Assistant](behavior/uc-09-assistant.puml) | FR-23–29 | `ai_conversations`, `ai_messages` plus owned profile, derived metrics, active goal and active plan context | FT-09; NFT-02/04 |
| [BP-10 — Approved Knowledge Ingestion](behavior/bp-10-knowledge-ingestion.puml) | FR-25, FR-29 | External AI/RAG retrieval store | Derived retrieval acceptance |

FR-30 and FR-32 apply across schema integrity, ownership and dependent views. FR-31 governs interactive UI where applicable. FR-33–34 cover integration and release operations. [Specification traceability and verification](../diagrams/requirement_specification_report.md#11-traceability-and-verification)

## 4. Execution-flow analysis

### 4.1 Accounts and profile (UC-01–UC-02)

Firebase establishes the session for email/password registration or sign-in. Healthora resolves or creates the account using the verified `app_users.firebase_uid`. Express verifies the Firebase ID token on each protected request and derives ownership from the resolved account. Missing, invalid or expired tokens return `401 Unauthorized`. Absent and foreign-owned resources return the same `404 Not Found`. Signing out through Firebase returns the user to the signed-out view.

Each user has at most one `user_profiles` row. The profile stores `birth_date`, `height_cm`, `sex_for_calculation`, `activity_level` and `dietary_preferences`. Using a birth date lets age be derived for the relevant date. Validate supplied values, leave missing values unset and show incomplete onboarding when the profile is absent. Dependent views use the updated profile after a successful save.

### 4.2 Metrics, active goal and check-in streaks (UC-03–UC-05)

Current weight comes from the first owned measurement ordered by `measured_at DESC, created_at DESC, id DESC`. BMI is calculated on demand as weight in kilograms divided by height in meters squared. Mifflin-St Jeor BMR in kcal/day is `10 × weightKg + 6.25 × heightCm − 5 × ageYears + adjustment`. Derive age from `birth_date` and use `+5` for the male calculation input or `−161` for the female calculation input. Report each metric as unavailable when its required inputs are missing or invalid.

Setting or changing a goal writes `goal_type`, `target_weight_kg`, `goal_started_at` and `goal_start_weight_kg` directly to `user_profiles`, capturing the latest weight when available. Routine measurements preserve the goal's start time and start weight. Weight entries are optional and accept positive weights at current or historical timestamps, including several on one local day. Trends use chronological measurement order.

For today's applicable active plan in `Europe/Istanbul`, upsert one `plan_check_ins` row on `(user_id, check_date)` with its plan ID and computed cycle day. Yes stores `true`, No stores `false`, and absence means `unanswered`. Derive the streak at read time across plans. Today's No returns zero. Start at today for Yes or at yesterday for an unanswered day, and count consecutive Yes answers backward until a No or missing date.

### 4.3 21-day cyclic diet plans and calendar (UC-06–UC-07)

An explicit proposal request sends current BMR, activity level, active goal and dietary preferences to the external AI service. Validate that the result has exactly one of each `day_number` from 1 through 21 and at least one meal per day. Show a preview with unsupplied nutrients as `null`. On explicit approval, save the plan as `saved` in one transaction with all days and meals, SQL `NULL` for unsupplied nutrients, and a `generation_context` snapshot of the inputs and metrics used for generation. A retry with the same `client_request_id` for that user resolves to the same saved plan.

Activation is a separate action. It sets the replacement's cycle and effective start dates and makes it the sole `active` plan. In that transaction, archive any prior active plan first, setting `active_until` to its first inapplicable local date. A same-day switch after either Yes or No returns `409 Conflict` with both the current plan and check-in intact. Archiving retains applicable history and check-ins. Changes to published content create a new plan version.

The calendar uses `Europe/Istanbul` dates to select the caller's applicable active or formerly active plan. A date must be on or after both `start_date` and `active_from` and strictly before `active_until` when set. The cycle uses `dayNumber = (calendarDaysSinceStart % 21) + 1`, with `start_date` at offset zero. Day 22 reuses Day 1's stored meals. If no plan applies, show the empty state.

### 4.4 Transient blood-test PDF interpretation (UC-08)

Accept a PDF within an owned `ai_conversations` thread and extract text within the request for educational interpretation. The external AI service returns a non-diagnostic explanation with an explicit disclaimer that it does not replace professional medical advice. Both processing services immediately delete temporary PDF copies and discard extracted text after success or failure. The only persisted PDF-derived content is the validated interpretation and disclaimer as an assistant message in `ai_messages`.

### 4.5 Conversational assistant and knowledge ingestion (UC-09, BP-10)

For a question in an owned conversation, build bounded context from relevant conversation history, current profile, on-demand metrics, active goal and the applicable active 21-day plan. Retrieve relevant approved knowledge and retain genuine `source_references` when supplied. Treat retrieved and uploaded content as input subject to the same access controls.

Persist user and assistant messages in sequence in `ai_messages`. A supplied `request_id` deduplicates retries within the same conversation and role. Express maps upstream failure, including `503 Service Unavailable`, or unusable output to `502 Bad Gateway` and exceeded deadlines to `504 Gateway Timeout`. The UI keeps the thread available and offers a retry.

BP-10 validates approved health and nutrition sources, preserves provenance, prepares passages and embeddings, and publishes successfully indexed content to the external AI/RAG retrieval store.

## 5. Structural data analysis and reconciliation

### 5.1 Conceptual and E-R correspondence

| Domain class | PostgreSQL table | Cardinality and integrity |
|---|---|---|
| `User` | `app_users` | One application account per verified `firebase_uid`. |
| `UserProfile` | `user_profiles` | Zero or one per user. `user_id` is both PK and FK. Stores the active goal. |
| `WeightMeasurement` | `weight_measurements` | Zero or more per user. Each has a positive weight and a measurement timestamp. |
| `NutritionPlan` | `nutrition_plans` | Zero or more per user. The partial unique index `UNIQUE (user_id) WHERE status = 'active'` permits at most one active plan. |
| `PlanDay` | `plan_days` | Exactly 21 per plan. `(plan_id, day_number)` is unique. |
| `PlanMeal` | `plan_meals` | One or more per plan day. Unspecified nutrients are nullable. |
| `PlanCheckIn` | `plan_check_ins` | Zero or more per user and plan, with `UNIQUE (user_id, check_date)`. The composite FK `(plan_id, user_id)` references `nutrition_plans(id, user_id)` and restricts deletion of referenced plans. |
| `AiConversation` | `ai_conversations` | Zero or more per user. |
| `AiMessage` | `ai_messages` | Zero or more per conversation. Sequence is unique per conversation and supplied request IDs are unique per conversation and role. |

The deferred `validate_new_plan`, `validate_plan_days` and `validate_plan_meals` constraint triggers verify at commit that each affected plan contains exactly 21 days and at least one meal per day. A check-in trigger verifies the plan's effective date and computed cycle day.

All nine tables enable RLS. `healthora_firebase_subject()` extracts the Firebase subject from the verified claims. The `read_own_rows` policies match the subject to `app_users.firebase_uid` and grant authenticated users read access through direct ownership or the visible parent plan, plan day or conversation. Application writes use the trusted backend role with caller ownership checks. [Schema rules and RLS](../backend/DATA_MODEL.md#row-level-security) · [E-R constraints](data/er-diagram-notes.md)

### 5.2 Revision 2 gap closure summary

| Former v1.1 gap | Revision 2 disposition |
|---|---|
| D-01 — Firebase identity mapping | Closed by the required, unique `app_users.firebase_uid`. `display_name` is optional. |
| D-02 — Profile age and current weight | Closed by `user_profiles.birth_date` and separately timestamped `weight_measurements` with deterministic latest-weight ordering. |
| D-03 — Active goal representation | Closed by the four active goal fields on the user's single `user_profiles` row. |
| D-04 — Progress and streaks | Closed by chronological weight measurements, `plan_check_ins` and a cross-plan streak derived at read time. |
| D-05 — Nutrition logging model | Superseded by user-approved cyclic 21-day plans and the planned-meal calendar. |
| D-06 — Blood-result data model | Superseded by request-scoped PDF interpretation and assistant-text persistence. |
| D-07 — Conversation and retrieval storage | Closed by `ai_conversations`, `ai_messages` and the external AI/RAG retrieval store. Conversation-text retention remains an operational decision. |
| D-08 — Plan context, cycle dates and nutrients | Closed by `generation_context`, `day_number` 1–21, effective dates and nullable meal nutrients. |

## 6. Business rules and acceptance checks

The following checks connect BR-01–BR-12 to FT-01–FT-09. They describe expected application behavior for release verification. [Business rules](../diagrams/requirement_specification_report.md#7-business-rules-and-calculation-policies) · [Acceptance scenarios](../diagrams/test_specifications.md)

| Acceptance check | Business rules | Expected observation |
|---|---|---|
| FT-01 — Account and authentication | BR-10 | Registration and later sign-in resolve the same account via the verified UID. Missing or invalid tokens return `401`. NFT-02 verifies ownership and matching `404` responses. |
| FT-02 — Health profile | — | An absent profile shows incomplete onboarding. Saving and reloading preserves supplied fields and leaves omitted fields unset. |
| FT-03 — Metabolic metrics | BR-01–03 | Missing inputs produce unavailable metrics. At 80 kg, 180 cm and age 25 with the male calculation input, BMI is about 24.69 and BMR is 1,805 kcal/day. Check measurement-time precedence and tie-breakers, then verify recomputation after an input changes. |
| FT-04 — Weight goal | BR-03–04 | A goal change captures the current time and latest available weight. Subsequent routine measurements preserve both start values. |
| FT-05 — Weight history and check-in | BR-03, BR-05–07 | Multiple measurements on one local day appear in chronological order. Reject check-in writes for another day. A Yes followed by a No for today updates one row. Test streaks across a plan boundary, including a start at yesterday if today is unanswered and a zero result if today is No. |
| FT-06 — Plan generation and management | BR-05, BR-08–09, BR-11 | Validate the 21-day preview with nullable nutrients and retain its original generation context through save. A mid-save or mid-activation failure rolls back the entire operation. Retry by the same save ID. Verify one active plan, archived history and a `409` for a same-day switch after either answer. Exercise concurrent activation and check-in writes. |
| FT-07 — Cyclic diet calendar | BR-05, BR-08–09 | Verify Days 1 and 21, Day 22 reusing Day 1, and the exclusive `active_until` boundary when a replacement takes effect. |
| FT-08 — PDF interpretation | BR-10–12 | Verify owned upload, in-request extraction, educational text and disclaimer. The transcript retains only the assistant explanation and disclaimer from the PDF flow. Check that both services retain zero PDF and extracted-text copies after success or failure. |
| FT-09 — Conversational assistant | BR-10–11 | Verify bounded owned context, ordered messages and genuine sources. Simulate upstream `503` and timeout to verify `502` and `504`, retryable UI feedback and no duplicate messages on retry with the same request ID. |

## 7. Quality and design implications

- **Performance and accessibility.** NFR-01 targets p95 below 300 ms for primary non-AI REST reads and writes under agreed staging conditions. NFT-01 records the workload and result. NFR-05 covers responsive layouts, accessible forms and clear feedback for loading, empty and error states.
- **Access and privacy.** NFR-02 and NFT-02 exercise token validation and direct and inherited ownership. NFR-03 and NFT-03 require redaction of tokens, personal health data, raw PDFs and extracted PDF text in logs, traces and monitoring.
- **AI resilience and retrieval.** NFR-04 and NFT-04 cover `502` and `504` mappings, retry UI and PDF cleanup on failure. NFR-09 evaluates retrieval relevance, genuine attribution, educational safety and isolation of user context.
- **Delivery and recovery.** NFR-06–08 and FR-33–34 cover review, regression checks, reproducible migrations and deployment, HTTPS, protected secrets, monitoring, backups and verified recovery.

## 8. Open decisions and readiness

The schema and modeled business rules form the Revision 2 baseline. These implementation details require confirmation. [Specification Section 12](../diagrams/requirement_specification_report.md#12-assumptions-and-decisions-to-confirm)

| Topic | Pending detail |
|---|---|
| H4 calculation inputs | Confirm accepted inputs, how to present missing or unsupported values, and supported activity levels and multipliers. Mifflin-St Jeor is the baseline formula. |
| Module REST contracts | Finalize methods, paths, authorization, payloads and errors before module implementation. |
| Local date and concurrency | Confirm implementation wiring for the suggested defaults of resolving the local date once per write and serializing same-user activation and check-in transactions. |
| U5 endpoint and authentication | Agree on the service URL, per-flow routes and methods, server-to-server authentication and the transient PDF exchange. |
| U5 plan payload and source metadata | Agree on the exact 21-day JSON shape, required and nullable fields, units, and mapping to `ai_messages.source_references`. |
| U5 PDF limits and deadlines | Agree on file size and page limits, enforcement on both services and per-flow upstream deadlines. The shared `502` and `504` mappings apply. |
| Runtime AI and retrieval | Confirm the external hosted LLM API provider and model, runtime configuration, approved sources and context limits with the AI team. The external service owns retrieval design. |
| U7 Express hosting | Select the hosting target and define deployment requirements and any operational endpoints. |
| Staging p95 and accessibility | Record the staging environment, dataset, request mix, concurrency and measurement window. Confirm the formal accessibility target. |
| Conversation retention and recovery | Finalize retention for persisted conversation text, backup frequency and recovery objectives. Immediate PDF and extraction cleanup is already required. |

## 9. Artifact verification

The conceptual and E-R diagrams show all nine classes and tables. The activity set contains all ten models (UC-01–UC-09 and BP-10), and the context and Level 1 DFDs match their Mermaid sources. The checked-in diagrams have locally rendered SVG and PNG previews. [Domain SVG](data/domain-model.svg) · [Domain PNG](data/domain-model.png) · [E-R SVG](data/er-diagram.svg) · [E-R PNG](data/er-diagram.png) · [Activity previews](behavior/README.md#activity-diagram-previews) · [DFD previews](behavior/dfd.md)

Artifact verification covers links, traceability, schema correspondence and rendering. Application acceptance results require separate execution of the Revision 2 functional and non-functional scenarios.

## 10. Frontend mockup note

The [UI mockup](UI%20mockup/index.html) is preserved as an early v1.1 concept prototype for reference. Active frontend implementation follows the Revision 2 baseline.

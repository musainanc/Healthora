# Healthora — Requirement Specification Report

| Document field | Value |
|---|---|
| Project | Healthora |
| Version | 2.0 |
| Date | 19 November 2026 |
| Status | Revision 2 requirements baseline |

## 1. Purpose and source baseline

This report defines the required behavior, data, interfaces, quality attributes and delivery constraints of the Healthora web application. **Shall** identifies a requirement. Planning dates record the proposed implementation sequence. Section 11 defines the verification required for this baseline.

| Source | Contribution |
|---|---|
| [Project charter](../CHARTER.md) | Project boundaries, technology, team roles and delivery constraints |
| [User stories](user_stories.md) | US-01–US-09, BDD acceptance criteria and business rules |
| [Use-case overview](healthora-use-cases.puml) and [assistant detail](healthora-assistant-use-cases.puml) | Actors and UC-01–UC-09, with detail for UC-08 and UC-09 |
| [Backend scope](../backend/SCOPE.md) and [backend decisions](../backend/DECISIONS.md) | Confirmed scope and behavior, suggested implementation defaults and open module decisions |
| [Revision 2 data model](../backend/DATA_MODEL.md) | Nine-table PostgreSQL schema, ownership, constraints and lifecycle rules, baselined 16 November 2026 |
| [Shared API contract](../backend/API_CONTRACT.md) and [AI service contract](../backend/AI_CONTRACT.md) | Express API conventions, supported AI flows and pending endpoint-level agreements |
| [Test specifications](test_specifications.md) and [functional fixtures](../../tests/acceptance/functional.scenarios.js) | Revision 2 acceptance scenarios and implementation-backed fixtures |
| [WBS](healthora-wbs.puml), [Gantt](healthora-gantt.puml) and [PERT](healthora-pert.puml) | Work packages and ownership, scheduled dates, dependencies and three-point estimates |

The confirmed backend decisions govern application data and interface behavior. WP-02 owns alignment of the Domain Model and E-R Diagram with the Revision 2 schema. The charter and README provide team background and repository information. [Project charter](../CHARTER.md) · [README](../../README.md)

## 2. Product overview and scope

Healthora is a web application for managing a private health profile, viewing metabolic metrics and weight progress, following a cyclic diet plan and receiving personalized educational guidance through an AI assistant.

### 2.1 In scope

- Firebase account registration, sign-in, session verification and sign-out, with a private physical profile and dietary preferences.
- Current BMI and Mifflin-St Jeor BMR, an active weight goal, and optional timestamped weight measurements and trends.
- AI-generated 21-day diet plan proposals, user review, save, activation and archiving, and a cyclic calendar showing planned meals.
- Daily Yes/No adherence check-ins for the applicable active plan and a streak computed from those answers.
- User-owned assistant conversations with relevant personal context and a transient blood-test PDF interpretation flow.
- React, Express, Supabase-hosted PostgreSQL, external AI/RAG integration, verification, CI/CD and cloud deployment.

### 2.2 Out of scope

- Wearable devices and real-time sensor measurements.
- Native iOS or Android applications.
- Integration with hospitals, laboratories, pharmacies or electronic health record systems.
- Medical diagnosis, disease confirmation, prescription, treatment recommendations and emergency services.

The [backend scope](../backend/SCOPE.md) defines the application data boundary. Blood-test PDF explanations are educational and shall state that they do not replace professional medical advice.

## 3. System actors and implementation accountability

### 3.1 System actors

| Actor / participant | Role in the system |
|---|---|
| Visitor | Registers or signs in through Firebase Authentication. |
| Authenticated user | Manages their own profile, goal, weight measurements, plans, adherence answers and assistant conversations. |
| Firebase Authentication | Authenticates credentials, establishes sessions and issues ID tokens. |
| External AI service | Generates structured 21-day proposals, contextual replies and educational PDF interpretations. It supplies retrieval and genuine source metadata where available. |

### 3.2 Implementation accountability

Section 11 maps requirements and verification to component owners. Section 13 retains task assignments and the WP-01–WP-06 responsibilities for research, design, requirements engineering, coverage and security analysis. Task assignments identify accountability across concurrent activities. [Charter role definitions](../CHARTER.md)

## 4. System context and architecture constraints

The React browser client shall use Firebase Authentication and communicate with the Express REST API. Express shall verify the caller, enforce record ownership, use PostgreSQL repositories and call the external AI/RAG service with relevant context.

| ID | Constraint |
|---|---|
| ARC-01 | The frontend shall use React, JavaScript and/or TypeScript, HTML5 and CSS3. |
| ARC-02 | The backend shall use Node.js, Express.js and a REST API mounted under `/api/v1`. |
| ARC-03 | Application persistence shall use the nine Revision 2 tables in the PostgreSQL `public` schema on Supabase, with versioned migrations and RLS. |
| ARC-04 | Identity authentication shall use Firebase Authentication and link the verified Firebase subject to `app_users.firebase_uid`. |
| ARC-05 | The AI gateway shall integrate an external hosted LLM API provider. Provider and model configuration remains managed by the AI module. |
| ARC-06 | The external AI/RAG integration shall support grounding with approved health and nutrition knowledge. Adding application-owned RAG or vector tables requires explicit AI team approval. |
| ARC-07 | Build, verification and cloud deployment shall use CI/CD and separate staging and production configuration. |

Gemini, Claude and ChatGPT support the charter's development workflow. Human team members shall review their contributions before acceptance into the codebase.

## 5. Functional requirements

### 5.1 Accounts and health profiles

| ID | Requirement | Origin |
|---|---|---|
| FR-01 | The system shall support email/password registration and login through Firebase Authentication. When Firebase establishes an authenticated session, Healthora shall resolve or create the `app_users` row using the verified `firebase_uid`. | US-01, C |
| FR-02 | The system shall sign users out through Firebase and return them to the signed-out view. The UI shall explain authentication failures. | US-01, C |
| FR-03 | The backend shall verify the Firebase ID token on each protected request, resolve the caller and enforce ownership. It shall return `401 Unauthorized` when the token is missing, invalid or expired. | US-01, API contract, C |
| FR-04 | A user shall be able to create, read and update their profile. The system shall validate supplied `birth_date`, `height_cm`, `sex_for_calculation`, `activity_level` and `dietary_preferences` in their one-to-one `user_profiles` row. Missing values shall remain unset. | US-02, data model, C |
| FR-05 | Profile views shall show the saved values or indicate incomplete onboarding when the profile is absent. Dependent views shall use current profile values after a successful change. | US-02, D/I |

### 5.2 Metabolic metrics and weight goals

| ID | Requirement | Origin |
|---|---|---|
| FR-06 | The system shall calculate current BMI on demand from the current height and latest weight measurement as defined in Section 7 and show the result. | US-03, D |
| FR-07 | The system shall derive age from `birth_date` and calculate current Mifflin-St Jeor BMR on demand using the latest weight, current height and supported `sex_for_calculation` input. The estimate is in kcal/day. | US-03, data model, D |
| FR-08 | Metric calculation shall use available, valid inputs and indicate when required inputs are missing. The current BMR shall be derived at read time. Plan generation shall capture the inputs and metrics used in `nutrition_plans.generation_context`. | US-03/06, data model, D/E |
| FR-09 | A user with a profile shall be able to set or change a loss, maintenance or gain goal. The system shall update `goal_type`, `target_weight_kg`, `goal_started_at` and `goal_start_weight_kg` in `user_profiles`, taking the latest measurement as the start weight when available. | US-04, data model, D |
| FR-10 | The goals and progress views shall show the active goal and available progress data. A routine weight measurement shall preserve the goal's start time and start weight. | US-04/05, D/F |

### 5.3 Weight history and daily plan adherence

| ID | Requirement | Origin |
|---|---|---|
| FR-11 | Users shall be able to record optional weight measurements with a positive `weight_kg` and a current or historical `measured_at`. The system shall accept multiple measurements on the same day. | US-05, data model, F |
| FR-12 | The system shall show the user's weight trend in chronological measurement order. The current weight shall come from the latest `weight_measurements` row using the ordering in Section 7. | US-03/05, data model, F |
| FR-13 | The system shall accept a Yes or No check-in for today's applicable active plan in `Europe/Istanbul`. It shall upsert one `plan_check_ins` row per user and date, tied to the plan and cycle day, and derive the adherence streak at read time under BR-07. | US-05, backend decisions, F |

### 5.4 21-day cyclic diet plans and calendar

| ID | Requirement | Origin |
|---|---|---|
| FR-14 | On explicit request, the system shall use the computed BMR, activity level, active goal and dietary preferences to request a personalized plan proposal. It shall validate exactly 21 numbered days and at least one planned meal per day, keep unsupplied nutrients `null` in the proposal and display a preview for review. | US-06, AI contract, X/E |
| FR-15 | On explicit approval, the system shall save the plan as `saved`, with its generation context, all 21 cycle days and their meals in one transaction. At persistence, unsupplied nutrients shall be SQL `NULL`. A save retry with the same `client_request_id` for the user shall resolve to the same plan. | US-06, data model, E |
| FR-16 | Users shall be able to select a local calendar date and see the applicable active or formerly active plan's meals, using the 21-day mapping in BR-05. The calendar shall reuse the stored cycle days as the plan repeats. | US-07, backend decisions, X/E |
| FR-17 | Users shall explicitly activate a saved plan. Activation shall set the cycle and effective start dates, archive any previous active plan in the same transaction and maintain at most one active plan per user. A same-day switch after any check-in shall return `409 Conflict` and leave the current plan and its check-in intact. | US-06, backend decisions, E |
| FR-18 | Users shall be able to archive an eligible plan while retaining its content, applicable historical calendar and check-ins. Changes to active or archived plan content shall be saved as a new plan version. | US-06, data model, E |

### 5.5 Transient blood-test PDF interpretation

| ID | Requirement | Origin |
|---|---|---|
| FR-19 | An authenticated user shall be able to upload a blood-test PDF in their assistant conversation. The backend shall enforce conversation ownership and extract text for interpretation within that request. | US-08, UC-08, V/H |
| FR-20 | The backend and the external AI service shall immediately delete any temporary PDF copies they hold and discard temporary extraction data when processing succeeds or fails. | US-08, AI contract, V/L |
| FR-21 | The assistant shall return an educational, non-diagnostic interpretation with an explicit disclaimer that it does not replace professional medical advice. | US-08, UC-08, V/H |
| FR-22 | The system shall persist only the PDF interpretation and its disclaimer as an `assistant` text message in `ai_messages` within the user's `ai_conversations` thread. | US-08, data model, AI contract, V/H |

### 5.6 Conversational assistant, retrieval and personalization

| ID | Requirement | Origin |
|---|---|---|
| FR-23 | An authenticated user shall be able to ask wellness, nutrition and diet questions in a new or existing conversation they own. | US-09, UC-09, L/H |
| FR-24 | The backend shall construct bounded context from relevant conversation history and available profile data, on-demand metrics, the active weight goal and the active 21-day plan. The PDF interpretation flow may use extracted PDF text within its request. | US-08/09, AI contract, G/H |
| FR-25 | The external AI/RAG integration shall support retrieval of relevant approved health and nutrition knowledge for grounded replies. | Charter, AI contract, R/G |
| FR-26 | The system shall retain and present genuine source metadata when supplied and display the applicable educational disclaimer. | US-08/09, G/H |
| FR-27 | The system shall persist normal chat user and assistant messages in the caller's conversation in sequence order. When a request ID is supplied, a retry shall avoid duplicate messages for each role in that conversation. | US-09, data model, H |
| FR-28 | The backend shall map an upstream failure, including an upstream `503`, to `502 Bad Gateway` and a deadline exceeded to `504 Gateway Timeout`. The chat UI shall preserve the conversation and show a retryable service-unavailable message. | US-09, API and AI contracts, L/H |
| FR-29 | The assistant shall use only relevant data scoped to the authenticated user. Retrieved and uploaded content shall be treated as input and shall have no authority over access controls. | WBS R/G/J |

### 5.7 Platform, integration and deployment

| ID | Requirement | Origin |
|---|---|---|
| FR-30 | The system shall implement the nine-table schema, migrations, ownership constraints, RLS and user-scoped repositories with transactions for related writes. | Data model, B |
| FR-31 | The frontend shall provide responsive navigation, reusable components, accessible forms and loading, empty and error states for supported features. | WBS U/X |
| FR-32 | The integrated system shall reflect changes to the profile, goal, weight measurements, active plan and check-ins in dependent views and assistant context where applicable. | WBS I |
| FR-33 | CI/CD shall automate quality checks, tests and builds and support staging verification before production release. | WBS Q |
| FR-34 | Production release shall support migrations, secret configuration, HTTPS, health checks, sanitized logging, monitoring, backups and rollback. | WBS Q/P/Z |

## 6. Use cases and acceptance scenarios

### 6.1 Use-case diagrams

The system overview shows UC-01–UC-09 and their actors. The assistant detail shows UC-08 and UC-09, including conversation ownership, transient PDF processing and the upstream failure mapping. [System overview](healthora-use-cases.puml) · [Assistant detail](healthora-assistant-use-cases.puml)

### 6.2 Use-case flows

UC-01 covers visitor registration and login as well as session verification and logout. UC-02–UC-09 require authentication and enforce record ownership. Each UC maps to the corresponding US by numeric suffix. [User stories and BDD scenarios](user_stories.md)

| Use case | Preconditions and main flow | Successful result | Alternative or failure flow |
|---|---|---|---|
| UC-01 — Account & Authentication (US-01) | A visitor registers or signs in with email and password through Firebase. The backend verifies the ID token on protected requests. | Firebase establishes a session. The verified UID resolves or creates the corresponding application user, and protected requests operate within that user's ownership. | Invalid credentials show an error. A missing, invalid or expired token returns `401`. Signing out returns the client to the signed-out view. |
| UC-02 — Health Profile (US-02) | The user opens their profile or submits physical details and dietary preferences. | Supplied values are validated, stored and shown on reload. Omitted values remain unset. | An absent profile is shown as incomplete onboarding. Invalid input is identified for correction. |
| UC-03 — Metabolic Metrics (US-03) | The user opens the metrics view with the profile and measurement inputs needed for each calculation. | The view shows current BMI and Mifflin-St Jeor BMR computed from the current profile and latest weight. With 80 kg, 180 cm, age 25 and the male calculation input, results are approximately 24.69 and 1,805 kcal/day. | A metric with missing calculation inputs is shown as unavailable. |
| UC-04 — Weight Goal (US-04) | The user has a profile and sets or changes their goal type and target weight. | The active goal fields are updated. The goal start time and available starting weight are captured. | Invalid goal inputs are rejected. A routine weight entry preserves the goal's starting values. |
| UC-05 — Weight History, Daily Adherence Check-in & Dynamic Streak (US-05) | The user can add an optional weight measurement or review trends. With an applicable active plan today, the user can answer or revise today's check-in. | Measurements are displayed in chronological order. One check-in is stored for today's local date and the streak is derived from consecutive Yes answers, including across successive plans. | Multiple weight entries on one date are allowed. Check-in writes for other dates are rejected. Today's No returns a zero streak. If today is unanswered, the count starts yesterday. |
| UC-06 — 21-Day Cyclic Diet Plan Generation & Management (US-06) | The user requests a proposal using available generation inputs, reviews it and explicitly approves saving. They may subsequently activate a saved plan or archive an eligible plan. | The preview has 21 numbered days and valid meals. Approval saves the plan and children atomically and retries resolve to the same saved plan. Activation makes it the sole active plan and archives any previous plan in the same transaction. Archiving preserves content and history. | An invalid AI proposal is rejected. A switch after today's Yes or No check-in returns `409` and preserves the current plan and check-in. |
| UC-07 — Cyclic Diet Calendar (US-07) | The user selects a date in the local calendar. | An applicable active or previously active plan supplies the meals for the calculated cycle day. Calendar day 22 displays the stored Day 1. | A date with no applicable plan shows an empty state. The user can explicitly request and activate a replacement subject to UC-06. |
| UC-08 — Transient Blood-Test PDF Interpretation (US-08) | The user uploads a PDF in a conversation they own. The backend extracts text within the request and calls the AI service for interpretation. | The user receives an educational, non-diagnostic explanation with a medical disclaimer. Only that text is persisted as an assistant message for the PDF flow. | Temporary PDF copies and extraction data are deleted or discarded immediately on success or failure. Invalid uploads and upstream failures follow Section 9. |
| UC-09 — Conversational Wellness & Nutrition Assistant (US-09) | The user submits a question in a new or existing conversation they own. | The reply uses relevant history and available profile, current metrics, active goal and active plan. Messages are stored in sequence with genuine sources when available. | Upstream failure, including `503`, returns `502`. A timeout returns `504`. The UI preserves the conversation and offers a retry. |

## 7. Business rules and calculation policies

| ID | Rule |
|---|---|
| BR-01 | `BMI = weightKg / (heightCm / 100)²`. Calculate from a positive height and the current positive weight. |
| BR-02 | `BMR = 10 × weightKg + 6.25 × heightCm − 5 × ageYears + adjustment`. Mifflin-St Jeor uses `+5` for the male calculation input and `−161` for the female calculation input. Derive age from `birth_date` and calculate on demand. Stored generation-time BMR and its inputs belong in the plan's `generation_context` snapshot. |
| BR-03 | Current weight is the first row for the user ordered by `measured_at DESC, created_at DESC, id DESC`. A measurement may be historical or current and shall have a positive weight. The database rejects `measured_at` later than the SQL statement's start. |
| BR-04 | Setting or changing the active goal sets `goal_started_at` and records the latest measured weight as `goal_start_weight_kg` when available. Routine measurements leave those fields intact. |
| BR-05 | Use `Europe/Istanbul` local calendar dates. A published plan applies on or after both `start_date` and `active_from`, and before `active_until` when set. For an applicable date, `dayNumber = (calendarDaysSinceStart % 21) + 1`, with `start_date` at offset zero. Day 22 reuses Day 1. Repeating uses the same 21 rows. New generation and activation each require explicit user action. |
| BR-06 | Accept check-in writes only for today's local date and the caller's applicable active plan. Upsert on `(user_id, check_date)`, storing the plan and computed cycle day. Yes is `true`, No is `false`, and an absent row means `unanswered`. Historical answers remain readable. |
| BR-07 | Derive the streak at read time from `plan_check_ins`. Start at today for a Yes answer or yesterday if today is unanswered. Return `0` if today's answer is No. Count consecutive `true` answers backward across plan boundaries and stop at the first No or missing date. |
| BR-08 | Save begins in `saved` status. Activation assigns `start_date` and `active_from` to the replacement. In the same transaction, archive the previous active plan first and set its `active_until` to the first local date on which it ceases to apply. Reject a same-day switch if today's check-in exists, regardless of its answer. |
| BR-09 | A plan stores each cycle day 1 through 21 once and at least one planned meal for each day. Plans in `active` or `archived` status retain their published content. A content revision is a new plan version. Unsupplied meal nutrient values remain `NULL`. |
| BR-10 | Establish caller identity solely from the verified Firebase ID token. A body or query `userId` shall never determine identity or ownership. Use the same `404 Not Found` response for absent and foreign-owned resources. |
| BR-11 | Use only relevant, available context from the authenticated user and genuine knowledge sources. AI output shall be validated before the application presents a proposal or persists generated content. |
| BR-12 | PDF files and extracted text are request-scoped on both services. Retain the educational interpretation and its non-diagnostic disclaimer as assistant message text. |

## 8. Data requirements

The Revision 2 schema consists of the following nine PostgreSQL tables in `public`. H1 defines the schema, and U1 runs the authoritative migrations for fresh or local Supabase installations from `database/migrations/`. The hosted project has its own migration history. [Revision 2 data model and U1 migration rules](../backend/DATA_MODEL.md)

| Table | Stored information | Ownership and integrity |
|---|---|---|
| `app_users` | Application ID, unique `firebase_uid`, optional `display_name` and audit timestamps. | The verified Firebase subject matches `firebase_uid`. Firebase manages credentials and authentication tokens. |
| `user_profiles` | `birth_date`, `height_cm`, `sex_for_calculation`, `activity_level`, JSONB `dietary_preferences`, `goal_type`, `target_weight_kg`, `goal_started_at`, `goal_start_weight_kg` and `updated_at`. | `user_id` is both PK and FK to `app_users`, allowing at most one profile per user. Missing optional inputs stay unset. |
| `weight_measurements` | Positive `weight_kg`, `measured_at`, `created_at` and `updated_at`. | Owned by `user_id`. Supports multiple same-day entries and the latest-weight ordering in BR-03. |
| `nutrition_plans` | Title, version, `status` (`saved`, `active`, `archived`), `start_date`, `repeat_mode` (`cycle_21`), `generation_context`, `client_request_id`, `active_from`, `active_until` and `created_at`. | Owned by `user_id`. Unique `(user_id, client_request_id)` makes saves idempotent. A partial unique index allows at most one active plan per user. Lifecycle constraints protect published content and history. |
| `plan_days` | `day_number` 1–21 and nullable `calorie_target` and `protein_target_g`. | Inherits ownership from `nutrition_plans` through `plan_id`. A plan has exactly 21 unique cycle days. |
| `plan_meals` | Meal type, order, title, optional description and portion description, optional calories, protein, carbs and fat. | Inherits ownership from `plan_days` through `plan_day_id`. Each day has at least one planned meal. Unsupplied nutrition values remain `NULL`. |
| `plan_check_ins` | `plan_id`, `check_date`, `plan_day_number`, boolean `followed_plan` and audit timestamps. | Owned by `user_id`, unique per user and date. The composite `(plan_id, user_id)` FK enforces plan ownership and restricts deletion of referenced plans. A trigger verifies the effective dates and computed cycle day. |
| `ai_conversations` | User-owned thread with optional title and audit timestamps. | Directly owned through `user_id`. |
| `ai_messages` | `sequence_number`, `role` (`user` or `assistant`), text `content`, `status` (`pending`, `completed`, `failed`), optional `source_references` and `request_id`, and audit timestamps. | Inherits ownership through `conversation_id`. Sequences are unique within a conversation. Supplied request IDs are unique per conversation and role. Store PDF explanations as assistant message text. |

Eight tables use `BIGINT GENERATED ALWAYS AS IDENTITY` IDs. Profile identity uses its existing `BIGINT` application user ID. `birth_date`, `start_date`, `active_from`, `active_until` and `check_date` use `DATE`. Day-based behavior uses `Europe/Istanbul`. Event timestamps use `TIMESTAMPTZ`.

All nine tables enable RLS. Hosted Supabase Third-Party Auth verifies Firebase tokens. The `healthora_firebase_subject()` helper derives the nonempty `sub` when the issuer matches the Firebase secure-token issuer for the token's audience. The `read_own_rows` policy grants authenticated users `SELECT` through the direct or inherited ownership paths in the table above. Table access for `PUBLIC` and `anon` is revoked. The trusted backend `service_role` has `SELECT`, `INSERT`, `UPDATE` and `DELETE` privileges, and Express shall scope its repository operations to the verified caller. Foreign keys, check constraints and triggers enforce the relationships and invariants, including validation of the complete plan at transaction commit. [Data model and RLS policies](../backend/DATA_MODEL.md#row-level-security)

## 9. External and internal interfaces

### 9.1 User interfaces

The frontend shall provide Firebase account screens, profile onboarding and settings, metrics and goal views, weight history and daily adherence, plan proposal review and plan management, a cyclic calendar, and assistant chat with PDF upload. Forms and data views shall provide accessible validation, loading, empty, success and error states. Navigation shall reflect authentication state.

### 9.2 Shared REST contract

The Express API is mounted under `/api/v1`. Protected requests use `Authorization: Bearer <FIREBASE_ID_TOKEN>`. Express verifies the token and resolves `app_users.firebase_uid` before enforcing ownership. PostgreSQL field names use snake_case and API JSON uses camelCase, such as `plan_id` and `planId`. Serialize all `BIGINT` identifiers and references as JSON strings. Serialize local calendar dates as `YYYY-MM-DD` and `TIMESTAMPTZ` values as ISO-8601 timestamps with `Z` or an explicit UTC offset. Day-based behavior uses `Europe/Istanbul`. [Shared API contract](../backend/API_CONTRACT.md)

Failures use a JSON envelope with a stable `code`, a display-safe `message`, and safe structured `details` or `null`.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains an invalid value.",
    "details": null
  }
}
```

| Status | Meaning |
|---|---|
| `401 Unauthorized` | The Firebase ID token is missing, invalid or expired. |
| `404 Not Found` | The resource is absent or outside the caller's ownership. Both cases use the same response. |
| `409 Conflict` | The request conflicts with current state, such as a same-day plan switch after check-in. |
| `413 Content Too Large` | The request or upload exceeds the configured size limit. |
| `415 Unsupported Media Type` | The request or upload has an unsupported media type. |
| `422 Unprocessable Content` | The readable request fails field or domain validation. |
| `502 Bad Gateway` | The upstream AI service failed, including an upstream `503`, or returned an unusable response. |
| `504 Gateway Timeout` | The upstream AI service exceeded its configured deadline. |

Hasan owns H1–H6 and Ufkun owns U1–U7. Before implementing a module, its owner shall specify the applicable methods, paths, authentication and ownership checks, request and response fields, and errors in the shared API contract. Infrastructure modules record whether they have an HTTP surface. H1 and U1 already have schema and migration contracts. U5's public routes and upstream details remain pending; U7's deployment and any operational routes depend on hosting. [Module contracts](../backend/API_CONTRACT.md#module-ownership)

### 9.3 Service interfaces

Firebase handles user authentication and token issuance. Express enforces ownership and persistence through PostgreSQL repositories and validates upstream AI responses before returning a plan proposal or storing generated content. The client-facing HTTP conventions apply independently of the upstream protocol. [AI service contract](../backend/AI_CONTRACT.md)

| AI flow | Upstream exchange | Application behavior |
|---|---|---|
| Normal chat | Send the user message and relevant conversation and personal context. Receive assistant text and genuine source metadata when available. | Store the user and assistant messages in order in the caller's conversation. |
| Structured 21-day plan proposal | Send relevant profile, computed metrics, goal and dietary context. Receive a structured proposal with 21 numbered days and at least one meal per day. | Validate and preview the proposal, preserving missing nutrient values as `null`. Persist the plan and its children on explicit approval. Activation is a separate action. |
| Transient blood-test PDF explanation | Submit the PDF for transient upstream processing and receive assistant text. Express extracts text for interpretation within the same request. | Immediately delete temporary copies and discard extraction data on both sides after processing, including on failure. Store only the educational explanation with its disclaimer as an assistant message. |

U5 shall coordinate the exact upstream integration details in Section 12. Cloud configuration shall keep secrets out of browser bundles and source-controlled application configuration.

## 10. Non-functional requirements

| ID | Requirement | Verification |
|---|---|---|
| NFR-01 | Primary non-AI REST read/write requests shall achieve p95 response latency below 300 ms under the agreed test conditions. | Benchmark the implemented `/api/v1` routes under recorded staging load and dataset conditions. |
| NFR-02 | Protected requests with missing, invalid or expired authentication shall receive `401`. Absent and foreign-owned resources shall receive the same `404`. RLS and repository access shall enforce user isolation. | Verify token failures and direct and inherited ownership across private resources, including attempted ownership overrides. |
| NFR-03 | Application logs, traces and monitoring shall redact authentication tokens and personally identifiable health data, including PDF contents and extracted text. | Inspect success and failure telemetry for profile, plan and AI operations. |
| NFR-04 | AI failures and timeouts shall produce the responses in FR-28 and an understandable retryable message. The UI shall remain responsive and keep the conversation available. | Simulate upstream `503` and timeout, verify `502` and `504`, and retry the request. |
| NFR-05 | Forms and navigation shall support accessible interaction, readable feedback and responsive layouts. | Review navigation, forms and state feedback. Formal conformance remains open. |
| NFR-06 | Unit and component verification and human code review shall accompany implementation. Integrated regression shall verify cross-feature behavior before release. | Review changes and run integration and regression checks for the Revision 2 journeys. |
| NFR-07 | Migrations and deployment configuration shall be reproducible through version control and CI/CD. | Verify fresh and local installation through the U1 migration boundary and inspect CI evidence. |
| NFR-08 | Production shall use HTTPS and protected secrets and provide monitoring, health checks, backups and a verified rollback and restore procedure. | Verify deployment, smoke tests and recovery. |
| NFR-09 | Retrieval and personal-context processing shall preserve user isolation, support genuine source attribution when available and be evaluated for relevance and educational safety. | Evaluate retrieval, context selection, source attribution and educational disclaimers. |

The 300 ms target applies to non-AI requests. Section 12 tracks the upstream AI deadlines and operational settings.

## 11. Traceability and verification

FT-01–FT-09 map by numeric suffix to US-01–US-09 and UC-01–UC-09. The following checks extend the BDD flows with data, error and integration cases tied to the confirmed backend contracts. Release evidence requires running these scenarios against the implemented modules. [User stories](user_stories.md) · [Test specifications](test_specifications.md) · [Functional fixtures](../../tests/acceptance/functional.scenarios.js)

| Test / story / use case or scope | Requirement IDs | Revision 2 verification | Implementation tasks / owners |
|---|---|---|---|
| FT-01 / US-01 / UC-01 Account & Authentication | FR-01–03 | Register and log in through Firebase, resolve the account by verified UID, verify a protected session, sign out and reject invalid tokens. | C — Musa, Ege, Hasan |
| FT-02 / US-02 / UC-02 Health Profile | FR-04–05 | Create, update and reload the one-to-one profile, preserve unset fields and show incomplete onboarding for an absent profile. | C — Musa, Ege, Hasan |
| FT-03 / US-03 / UC-03 Metabolic Metrics | FR-06–08, FR-12 | Verify both formulas and recomputation after a profile or latest-weight change. Exercise the timestamp and ID tie-breakers and missing inputs. | D/F — Saltuğ, Musa, Hasan |
| FT-04 / US-04 / UC-04 Weight Goal | FR-09–10 | Set and change the active goal, capture the applicable starting values, and verify that a routine measurement preserves them. | D — Saltuğ, Hasan |
| FT-05 / US-05 / UC-05 Weight History, Daily Adherence Check-in & Dynamic Streak | FR-10–13 | Record same-day and historical measurements. Verify Yes, No and unanswered states, same-day upsert, local midnight, missed days and a streak across plans. | F — Musa, Hasan |
| FT-06 / US-06 / UC-06 21-Day Cyclic Diet Plan Generation & Management | FR-08, FR-14–15, FR-17–18 | Validate preview shape and nullable nutrients. Verify atomic save, generation snapshot, idempotent retry, single active plan, archived history and `409` after either answer. Exercise concurrent activation and check-in. | X/E — İlayda, Ufkun |
| FT-07 / US-07 / UC-07 Cyclic Diet Calendar | FR-16–18 | Verify effective-period boundaries, historical plan selection and Days 1, 21 and 22 using the same stored cycle rows. | X/E — İlayda, Ufkun |
| FT-08 / US-08 / UC-08 Transient Blood-Test PDF Interpretation | FR-19–22, FR-24, FR-26, FR-28–29 | Upload in the caller's conversation, verify extraction and disclaimer, inspect persisted assistant text and verify cleanup on success and failure. | V/L/G/H — Hasan, Ege, Musa, Ufkun |
| FT-09 / US-09 / UC-09 Conversational Wellness & Nutrition Assistant | FR-23–29 | Verify available current context, ordered text messages, genuine source metadata, retry deduplication, ownership isolation and the `502` and `504` responses. | L/R/G/H — Musa, Ufkun, Hasan, Ege |
| Database and integration | FR-30, FR-32 | Verify the nine-table migration, direct and inherited ownership, constraints and the profile-to-goal-to-21-day-plan-to-check-in-to-AI journey. | B/I — Hasan, Ufkun, Musa and component owners |
| UI foundation | FR-31, NFR-05 | Verify responsive navigation, accessible forms and state feedback. | U/X — Saltuğ, Ege, İlayda |
| Delivery platform | FR-33–34, NFR-06–08 | Verify review and regression evidence, CI, staging migration, production smoke tests, backup and restore, and rollback. | A/B/Q/I/J/K/P/Z |
| Performance | NFR-01 | Run NFT-01 against the implemented non-AI routes and record the p95 benchmark conditions and results. | J/K — İlayda, Ufkun and component owners |
| Security and privacy | NFR-02–03 | Run NFT-02 and NFT-03 against the implemented ownership paths and inspect telemetry for sensitive data. | C/G/J/K — Ege and backend/AI owners |
| AI resilience | NFR-04 | Run NFT-04 for upstream `503`, timeouts, retry behavior and PDF cleanup. | L/H/J/K — Musa, Ege, Ufkun |
| Retrieval and context quality | NFR-09 | Evaluate grounding, source attribution, context isolation and the educational PDF disclaimer. | R/G/H/J |

## 12. Assumptions and decisions to confirm

| Topic | Pending decision or implementation detail |
|---|---|
| H4 calculation inputs | Mifflin-St Jeor is the Revision 2 BMR formula. Confirm the accepted input values, the handling and presentation of missing or unsupported inputs, and the supported activity levels and multipliers before finalizing calculation fields. |
| Module REST contracts | Hasan and Ufkun shall complete method, path, ownership, payload and error details for their modules before implementation. Use the shared conventions in Section 9.2. |
| Local-date and concurrency implementation | The day-based rules in Section 7 are confirmed. The suggested implementation defaults are to resolve the local date once per write and serialize activation and check-in writes for the same user before evaluating the rules inside their transactions. |
| U5 endpoint and authentication | Agree the external service URL, per-flow route and method, server-to-server authentication and exact exchange for transient PDF processing. |
| U5 plan payload and source metadata | Agree the exact 21-day JSON schema, required and nullable fields, units and mapping of genuine source metadata to `ai_messages.source_references`. |
| U5 PDF limits and deadlines | Agree maximum PDF size and page count, enforcement on both services and the upstream timeout for each flow. The shared `502` and `504` mappings apply. |
| Runtime AI and retrieval | Confirm the external hosted LLM API provider/model, approved knowledge sources, and context limits with the AI team. The external service owns retrieval design choices. |
| U7 Express hosting | Select the hosting target and confirm deployment requirements and any operational endpoints. |
| Performance and accessibility | Record the staging environment, request mix, concurrency, dataset and measurement boundaries for p95 verification. Confirm the formal accessibility target. |
| Conversation retention and recovery | Confirm retention for persisted conversation text, backup frequency and recovery objectives. Immediate PDF and extraction cleanup is a confirmed requirement. |

The implementation sequence follows the proposed dates in Section 13. Changes to scope or the final deadline require product-owner review. [Backend decisions](../backend/DECISIONS.md) · [API contract](../backend/API_CONTRACT.md) · [AI contract](../backend/AI_CONTRACT.md)

## 13. Implementation dependencies and delivery plan

The WBS groups implementation by component and includes cross-cutting charter responsibilities WP-01–WP-06. The PERT defines technical and resource dependencies. The Gantt assigns dates. The scheduled Days column uses most-likely elapsed calendar days with inclusive endpoints and component testing/review included. Section 13.2 gives separate probabilistic PERT estimates; these do not guarantee the scheduled deadline.

| Task | Deliverable | Owners | Start | End | Days | Predecessors |
|---|---|---|---|---|---|---|
| A | Architecture, contracts and bootstrap | Musa, Ufkun | 2026-10-08 | 2026-10-12 | 5 | — |
| B | PostgreSQL migrations and repositories | Hasan; Ufkun reviews | 2026-10-13 | 2026-10-19 | 7 | A |
| U | React foundation and API client | Saltuğ, Ege | 2026-10-13 | 2026-10-19 | 7 | A |
| Q | CI/CD and staging | Ufkun | 2026-10-13 | 2026-10-16 | 4 | A |
| C | Authentication and profiles | Musa, Ege, Hasan | 2026-10-20 | 2026-10-26 | 7 | B, U |
| X | Diet/calendar UI groundwork | İlayda | 2026-10-20 | 2026-10-26 | 7 | U |
| L | LLM gateway and fallback | Musa | 2026-10-20 | 2026-10-26 | 7 | B, Q |
| R | Knowledge ingestion and RAG | Ufkun | 2026-10-20 | 2026-10-29 | 10 | B |
| D | Metrics and weight goals | Saltuğ, Hasan | 2026-10-27 | 2026-10-31 | 5 | C |
| E | 21-day cyclic diet and calendar | İlayda, Ufkun | 2026-11-01 | 2026-11-06 | 6 | D, X, R |
| V | Blood-test PDF insight flow | Hasan, Ege | 2026-11-01 | 2026-11-06 | 6 | D |
| F | Weight history, progress and streaks | Musa, Hasan | 2026-11-07 | 2026-11-11 | 5 | E, D, V |
| G | Personalized context and retrieval integration | Ufkun; Hasan supports | 2026-11-12 | 2026-11-14 | 3 | F, E, V, R |
| H | Complete assistant experience | Musa, Ege | 2026-11-15 | 2026-11-17 | 3 | G, L, U |
| I | Full application integration | Musa and component owners | 2026-11-18 | 2026-11-20 | 3 | H, F, E, V, Q |
| J | Integrated acceptance, security and performance | İlayda, Ege, Ufkun | 2026-11-21 | 2026-11-22 | 2 | I |
| K | Fixes, hardening and regression | All; Musa coordinates | 2026-11-23 | 2026-11-26 | 4 | J |
| P | Production deployment | Ufkun, Musa | 2026-11-27 | 2026-11-28 | 2 | K |
| Z | Production verification and final freeze | Musa, Ufkun, İlayda | 2026-11-29 | 2026-11-30 | 2 | P |

The two critical paths are `A → B → C → D → E → F → G → H → I → J → K → P → Z` and `A → U → C → D → E → F → G → H → I → J → K → P → Z`. Each totals 54 calendar days. Parallel work includes B/U/Q, C/X/L/R and E/V. The R-to-E dependency reserves Ufkun's availability; V-to-F reserves Hasan's availability. Hasan leads database implementation while Ufkun implements CI/CD and reviews database work. Musa shares effort across authentication and the LLM gateway.

### 13.1 Established milestones and implementation alignment

| Charter milestone | Established deadline | Implementation alignment |
|---|---|---|
| Requirements Definition Report | 11 October 2026, 23:59 | Confirm feature scope and initial API contracts during A |
| Requirement Analysis Report | 18 October 2026, 23:59 | Review data contracts during B; database implementation completes 19 October |
| Software Design Report | 15 November 2026, 23:59 | Architecture/context baseline available; assistant completion follows on 17 November |
| Software Testing Report | 22 November 2026, 23:59 | Integrated verification J completes by this date |
| Codebase | 30 November 2026, 23:59 | Final production verification and code freeze Z |
| Presentation | TBA | No implementation date inferred |

Course deliverables are external deadline constraints and explicit project work packages in the WBS/Gantt. They run alongside implementation with part-time allocations; they are not extra serial activities on the implementation PERT path.

### 13.2 Three-point PERT estimates and schedule risk

For each implementation task, optimistic O = max(1, M − 2), most likely M = scheduled duration, and pessimistic P = M + 2 calendar days. These are provisional estimates requiring owner review, not historical measurements. Expected duration te = (O + 4M + P) / 6; variance = ((P − O) / 6)² in days². Dates in the Gantt remain the M-based baseline.

| Task | O | M | P | te (days) | Variance (days²) |
|---|---|---|---|---|---|
| A | 3 | 5 | 7 | 5.00 | 0.4444 |
| B | 5 | 7 | 9 | 7.00 | 0.4444 |
| U | 5 | 7 | 9 | 7.00 | 0.4444 |
| Q | 2 | 4 | 6 | 4.00 | 0.4444 |
| C | 5 | 7 | 9 | 7.00 | 0.4444 |
| X | 5 | 7 | 9 | 7.00 | 0.4444 |
| L | 5 | 7 | 9 | 7.00 | 0.4444 |
| R | 8 | 10 | 12 | 10.00 | 0.4444 |
| D | 3 | 5 | 7 | 5.00 | 0.4444 |
| E | 4 | 6 | 8 | 6.00 | 0.4444 |
| V | 4 | 6 | 8 | 6.00 | 0.4444 |
| F | 3 | 5 | 7 | 5.00 | 0.4444 |
| G | 1 | 3 | 5 | 3.00 | 0.4444 |
| H | 1 | 3 | 5 | 3.00 | 0.4444 |
| I | 1 | 3 | 5 | 3.00 | 0.4444 |
| J | 1 | 2 | 4 | 2.17 | 0.2500 |
| K | 2 | 4 | 6 | 4.00 | 0.4444 |
| P | 1 | 2 | 4 | 2.17 | 0.2500 |
| Z | 1 | 2 | 4 | 2.17 | 0.2500 |

Both critical paths in Section 13 remain critical using expected durations: 54.50 days versus the 54-day scheduled window. Each has summed variance 5.1944 days² and standard deviation about 2.28 days under the simplifying independent-duration assumption. Shared activities and resource constraints mean the paths are correlated; this is not a project completion probability. The expected duration already exceeds the deadline window by half a day and there is no explicit contingency buffer. Task owners must validate estimates and recover time through scope prioritization or shorter durations before treating 30 November as a reliable commitment; the charter deadline itself remains fixed.

### 13.3 Charter responsibility coverage

| Work package / component | Charter responsibility and owner | Deliverable / verification |
|---|---|---|
| WP-01 | Requirements engineering and functional scenarios — Saltuğ; Musa reviews | Definition report 11 October, analysis report 18 October; aligned IDs and acceptance baseline |
| WP-02 / B | Domain Model, E-R Diagram, database — Hasan; Ufkun collaborates | Design models reviewed against schema/contracts; design report 15 November |
| WP-03 / D / V / E | Calculation policy (Saltuğ), health metrics and PDF disclaimer rules (Hasan), and nutrition research (İlayda) | Validate health metrics, the 21-day cycle policy and educational PDF disclaimer rules. Record diet and nutrition constraints. |
| WP-04 / A | Architecture, AI development pipeline — Musa; human review by contributors | Prompt evaluations and reviewed AI-assisted code/tests in pull requests |
| A / Q | Git branching/versioning, CI/CD and cloud — Ufkun | Branch/review policy, reproducible build and release tags |
| J / WP-05 | Unit/functional testing, coverage, performance — İlayda | Coverage and benchmark evidence; testing report 22 November |
| J / WP-05 | Security testing, SonarQube, penetration testing — Ege | Staging security results and defect/regression evidence |
| WP-06 / I / Z | Project management, integration and delivery — Musa; team supports | Risks/decisions, milestone tracking, code freeze 30 November; presentation TBA |

WP-01–WP-06 are part-time project activities shown in the Gantt, with component responsibilities already allocated in the implementation network. Owners must account for this effort when validating PERT estimates. No additional course deadline or completion claim is inferred.

## 14. Release acceptance

The final release shall satisfy the following conditions:

1. Integrate the React client, Firebase authentication, Express API, nine-table PostgreSQL schema and external AI service. Verify the profile-to-goal-to-21-day-plan-to-check-in-to-AI journey.
2. Verify the US-01–US-09 and UC-01–UC-09 outcomes against the implemented system. Include deterministic metrics, same-day check-in edits and streaks, atomic plan replacement, historical calendar rendering and Day 22 reuse of Day 1.
3. Verify that the PDF flow discards temporary files and extracted text on success and failure and retains only the educational assistant interpretation with its disclaimer. Verify contextual chat persistence, genuine source attribution when available and retry after upstream failure or timeout.
4. Reconcile the functional and non-functional verification artifacts with Section 11 and collect implementation-backed evidence for acceptance, non-AI p95, authentication and RLS isolation, sensitive-data redaction and AI fallback.
5. Verify relevant corrections through regression and produce a verified release candidate.
6. Verify production migrations, HTTPS, configuration, health checks, monitoring, backups and rollback/restore.
7. Complete production smoke verification and tag and freeze the complete codebase by 30 November 2026, 23:59.

## 15. Reconciliation notes

| Artifact | Revision 2 reconciliation |
|---|---|
| User stories and use-case diagrams | The report follows the nine story and use-case pairs. UC-08 and UC-09 share the assistant interface, with distinct persistence rules for PDF interpretation and normal chat. |
| Backend specifications | The nine-table data model and confirmed decisions govern persistence, date handling and plan lifecycle. The shared API and AI contracts govern interface conventions and identify pending module details. |
| WBS, Gantt and PERT | Task E covers the 21-day cyclic diet and calendar. Task V is the blood-test PDF insight flow. The report carries forward owners, task dependencies, dates, durations and PERT estimates. |
| Test specifications, acceptance scenarios and requirements validator | Run the requirements validator for cross-document consistency. Collect release evidence by running the acceptance scenarios against the implemented modules and their test harness. [Test specifications](test_specifications.md) · [Functional fixtures](../../tests/acceptance/functional.scenarios.js) · [Requirements validator](../../tests/validate_requirements.py) |
| Requirement Analysis Report, Domain Model and E-R Diagram | Align these companion artifacts with the Revision 2 schema and story set under WP-01 and WP-02. The analysis report and design artifacts are absent from this checkout. |

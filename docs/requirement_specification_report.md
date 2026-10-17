# Healthora — Requirement Specification Report

| Document field | Value |
|---|---|
| Project | Healthora |
| Version | 1.2 |
| Date | 10 October 2026 |
| Status | Revised requirements baseline for team review |

## 1. Purpose and source baseline

This report specifies the behavior, data, interfaces, quality attributes and delivery constraints of the Healthora web application. It consolidates the project charter, implementation planning diagrams, user stories, acceptance criteria and test artifacts into a traceable development baseline. Requirements describe the software to be built; planning dates describe the proposed implementation sequence.

The word **shall** identifies a requirement. Established requirements come from the linked project artifacts. Details introduced to make those requirements implementable are identified as proposed decisions or derived acceptance checks. This document does not assert that implementation or testing has already been completed.

| Source | Contribution |
|---|---|
| [Project charter](CHARTER.md) | Product boundaries, mandated technology and delivery constraints relevant to requirements; authoritative source for team roles and project administration |
| [User stories](user_stories.md) | US-01–US-10, BDD acceptance criteria and business rules |
| [Test specifications](test_specifications.md) | FT-01–FT-10 and NFT-01–NFT-04 acceptance expectations |
| [Functional test file](../tests/functional.test.js) | Executable specification scenarios, example request paths and response fields |
| [WBS](healthora-wbs.puml) | Component implementation scope and task ownership |
| [PERT](healthora-pert.puml) | Three-point estimates, task dependencies, parallel branches and critical paths |
| [Use-case overview](healthora-use-cases.puml) and [assistant detail](healthora-assistant-use-cases.puml) | Actors, UC-01–UC-10 and include/extend relationships |
| [Gantt](healthora-gantt.puml) | Proposed dates, implementation handoffs and release sequence |

The diagram baseline includes WBS, PERT, Gantt and two use-case diagrams derived from the user stories. Domain Model and E-R Diagram production is assigned to WP-02; partial draft models are now supplied under `docs/analysis/data`. Their coverage and remaining gaps are analyzed in the [Requirement Analysis Report](analysis/requirement_analysis_report.md).

Project background, team biographies, repository details and general project administration remain in the [charter](CHARTER.md) and [README](../README.md). This report retains charter content where it defines product scope, actors, architecture constraints or acceptance obligations. Diagram-derived planning and responsibility coverage remain in Section 13, and user-story/test details remain in Sections 5–12 and 14.

## 2. Product overview and scope

Healthora shall provide a single web platform for users to manage health profiles, view calculated health metrics, set weight goals, log nutrition, monitor progress, record selected blood values and receive personalized educational wellness assistance.

### 2.1 In scope

- User registration, login, logout, authenticated sessions and private health profiles.
- BMI, BMR, activity-adjusted calorie estimates and goal-specific calorie targets.
- Weight loss, maintenance and gain goals, target weights, weight history, progress charts and habit streaks.
- Meal and portion logging, calorie and nutrient totals, diet planning and calendar-based history.
- Manual blood-test entry, reference-based flags, biomarker history and micronutrient tracking.
- A conversational AI assistant using authenticated user context and retrieved health/nutrition knowledge.
- React frontend, Express REST backend, PostgreSQL persistence, Firebase Authentication, integration, testing, CI/CD and cloud deployment.

### 2.2 Out of scope

- Wearable-device integration and real-time sensor measurements.
- Native iOS or Android applications.
- Hospital, laboratory, pharmacy or electronic health record integration.
- Medical diagnosis, disease confirmation, medication prescription or treatment recommendations.
- Emergency monitoring or emergency medical services.

Blood-value explanations and AI recommendations shall remain educational and shall not replace professional medical advice.

## 3. System actors and implementation accountability

### 3.1 System actors

| Actor / participant | Role in the system |
|---|---|
| Visitor | Registers or signs in; cannot access private health records |
| Authenticated user | Manages their own profile, goals, logs, plans, blood results and assistant conversations |
| Firebase Authentication | Provides identity and authentication tokens |
| LLM service | Generates assistant responses through the backend gateway |
| Retrieval subsystem | Supplies relevant knowledge and source metadata to assistant context |

No separate administrator-facing product module is specified in the current scope.

### 3.2 Implementation accountability

Section 11 maps requirements and verification to component owners. Section 13 retains the WBS/Gantt task assignments and the WP-01–WP-06 responsibility coverage, including research, design diagrams, requirements engineering, code coverage and security analysis. The [charter's role definitions](CHARTER.md) (Section 2) provide the full team roster and organizational roles.

Task assignments identify accountability and collaboration; they do not imply full-time allocation to every concurrent task.

## 4. System context and architecture constraints

The browser shall use a React application to communicate with an Express REST API. Firebase shall provide authentication; the backend shall verify identity before accessing user-owned PostgreSQL records. The backend shall integrate with the LLM gateway and RAG subsystem and shall construct assistant context from the authenticated user's records.

| ID | Constraint |
|---|---|
| ARC-01 | The frontend shall use React, JavaScript and/or TypeScript, HTML5 and CSS3. |
| ARC-02 | The backend shall use Node.js, Express.js and a REST API. |
| ARC-03 | Persistent application records shall use PostgreSQL with versioned migrations. |
| ARC-04 | Identity authentication shall use Firebase Authentication. |
| ARC-05 | The assistant shall integrate an open-source model from the Gemma or Qwen families; the exact model remains to be selected. |
| ARC-06 | RAG shall use embeddings, vector retrieval and context management; the embedding model and vector storage implementation remain to be selected. |
| ARC-07 | Build, verification and cloud deployment shall use a CI/CD pipeline and separate staging/production configuration. |

Application AI is separate from the charter's AI-assisted development workflow. Gemini, Claude and ChatGPT support prompt development, coding, review and test creation; human team members shall review their contributions before acceptance into the codebase.

## 5. Functional requirements

### 5.1 Accounts and health profiles

| ID | Requirement | Origin |
|---|---|---|
| FR-01 | The system shall register a user with valid email/password credentials, establish an authenticated session and redirect the user to profile setup. | US-01, FT-01, C |
| FR-02 | The system shall allow login and logout, reject invalid credentials with an understandable error and restrict private functionality to authenticated users. | US-01, WBS C |
| FR-03 | The backend shall verify authentication tokens and authorize access according to ownership of the requested record. | WBS C, NFT-02 |
| FR-04 | Users shall be able to create, read and update their age, height, weight, gender and activity level through validated profile forms. | US-02, FT-02 |
| FR-05 | A successful profile update shall persist the supplied values and display confirmation; dependent calculated views shall use the updated values. | US-02, WBS D/I |

### 5.2 Metrics, calorie calculations and goals

| ID | Requirement | Origin |
|---|---|---|
| FR-06 | The system shall calculate BMI from weight in kilograms and height in metres and display the result and applicable classification. | US-03, FT-03 |
| FR-07 | The system shall calculate BMR using the Mifflin-St Jeor formulas specified in Section 7 and display the estimate in kcal/day. | US-03, FT-03 |
| FR-08 | The system shall estimate maintenance calorie requirements using BMR and the user's activity level. | Charter, US-04, D |
| FR-09 | Users shall select a loss, maintenance or gain strategy and target weight; the system shall persist the active goal and calculate its daily calorie target. | US-04, FT-04 |
| FR-10 | The metrics dashboard and goal interface shall display current metrics, goal settings and personalized calorie targets. | US-03/04, WBS D |

### 5.3 Weight management and progress

| ID | Requirement | Origin |
|---|---|---|
| FR-11 | Users shall record dated weight entries and view their historical weight trend. | US-05, WBS F |
| FR-12 | The system shall display progress toward the active weight goal using historical records and progress indicators. | Charter, WBS F |
| FR-13 | The system shall track consistency from qualifying meal or weight logs, increment the streak on consecutive qualifying days and reset it after a missed full day. | US-05, FT-05 |

### 5.4 Diet, nutrition and calendar

| ID | Requirement | Origin |
|---|---|---|
| FR-14 | Users shall create, review, edit and delete dated meal entries containing meal category, food name, quantity/portion and calorie/nutrient values. | US-06, WBS E |
| FR-15 | The system shall aggregate daily calories and macronutrients and calculate remaining calories against the active target when meal records change. | US-06, FT-06, WBS E |
| FR-16 | Users shall select a calendar date and view only their meal records and aggregated nutrition for that date. | US-07, FT-07 |
| FR-17 | The system shall persist diet plans and display personalized nutrition suggestions aligned with the user's active goal. | Charter, WBS E/H |
| FR-18 | The system shall track available vitamin/mineral intake values and display a micronutrient overview; intake and blood concentrations shall remain distinct measures. | Charter, WBS E/V; derived data clarification |

### 5.5 Blood tests and educational insights

| ID | Requirement | Origin |
|---|---|---|
| FR-19 | Users shall manually record a supported biomarker name, numerical value, unit and test date and retrieve their recorded results. | US-08, FT-08 |
| FR-20 | The system shall compare a recorded value with its configured, unit-compatible reference interval and show LOW, NORMAL or HIGH. | US-08, WBS V |
| FR-21 | The system shall present biomarker history and trends without describing a reference flag as a medical diagnosis. | Charter, WBS V |
| FR-22 | Users shall request an educational explanation of a blood result; the displayed explanation shall include an explicit non-diagnostic disclaimer and advice to seek professional guidance. | US-09, FT-09 |

### 5.6 AI assistant, RAG and personalization

| ID | Requirement | Origin |
|---|---|---|
| FR-23 | Authenticated users shall submit health, nutrition and wellness questions through a conversational assistant interface and receive a response. | US-10, FT-10, L/H |
| FR-24 | The backend shall construct bounded assistant context from the user's available profile, metrics, goals, daily calorie balance, nutrition history and relevant blood records. | Charter, G |
| FR-25 | RAG shall ingest approved health/nutrition knowledge, create retrievable embeddings and supply relevant passages and source metadata for assistant responses. | Charter, R |
| FR-26 | The assistant interface shall display source references for retrieved information and educational disclaimers where applicable. | WBS G/H |
| FR-27 | Calorie-constrained nutrition recommendations shall use the user's remaining daily allowance and active goal. | US-10, FT-10 |
| FR-28 | AI timeouts and unavailable-service responses shall produce a friendly fallback without crashing or indefinitely blocking the interface. | NFT-04, WBS L/H |
| FR-29 | Assistant processing shall preserve user-data isolation and handle retrieved content as information rather than authority to bypass application controls. | WBS R/G/J |

### 5.7 Platform, integration and deployment

| ID | Requirement | Origin |
|---|---|---|
| FR-30 | The system shall provide persistent, user-scoped repositories, constraints and transactions for its core records. | B |
| FR-31 | The frontend shall provide responsive navigation, reusable components, accessible forms and loading/error states for the supported features. | U/X |
| FR-32 | The integrated application shall propagate relevant profile, goal and log changes into dependent dashboards and assistant context. | I |
| FR-33 | CI/CD shall automate quality checks, tests and builds and support staging verification before production release. | Q |
| FR-34 | Production release shall support migrations, secret configuration, HTTPS, health checks, sanitized logging, monitoring, backups and rollback. | Q/P/Z |

## 6. Use cases and acceptance scenarios

### 6.1 Use-case diagrams

[System overview (PlantUML)](healthora-use-cases.puml) shows all ten numbered use cases and external actors. [Assistant and blood insight detail (PlantUML)](healthora-assistant-use-cases.puml) shows mandatory included behavior and the conditional unavailable-service extension. Retrieval is internal to Healthora; Firebase and the LLM are external services.

### 6.2 Use-case flows

The primary actor for UC-02–UC-10 is an authenticated user. Each operation shall enforce ownership, validate its input and report failures without claiming success. UC-01 begins with a visitor.

| Use case | Preconditions and main flow | Successful result | Alternative / failure flow |
|---|---|---|---|
| UC-01 — Register and authenticate (US-01) | Visitor enters valid email/password; identity is created and session established. Existing user enters credentials to log in. | User identity is linked to application records; registration redirects to profile setup. FT-01 expects HTTP 201 with `userId` and `token`. | Invalid credentials deny access and show an error; logout ends access to protected UI. |
| UC-02 — Manage health profile (US-02) | User opens profile, supplies biometric fields and saves. | Validated values persist; update returns HTTP 200 and the displayed profile matches the saved data. | Invalid fields are identified; unauthorized requests are rejected. |
| UC-03 — View metabolic metrics (US-03) | A valid profile exists; user opens the metrics dashboard. | BMI, classification and BMR are displayed. For 80 kg, 180 cm, age 25, male: BMI approximately 24.69 and BMR 1805 kcal/day. | Missing or invalid inputs are identified before calculation. |
| UC-04 — Set weight goal (US-04) | Profile and maintenance estimate exist; user selects strategy and target weight. | Goal and daily calorie target persist. A 2400 kcal maintenance value with a 300 kcal deficit gives 2100 kcal. | Invalid or unsupported goal parameters are rejected. |
| UC-05 — Track progress (US-05) | User has a profile and tracking entries; user logs weight and opens progress. | Historical chart updates; a streak of 4 becomes 5 after the next consecutive qualifying day. | Duplicate same-day activity does not create multiple day increments; a missed full day resets the active streak under the proposed date policy. |
| UC-06 — Log a meal (US-06) | Active target exists; user enters a meal with portions and nutrient values. | Entry persists and daily totals update. With a 2000 kcal target and only a 450 kcal meal, remaining calories are 1550. | Invalid portion/nutrient input is rejected; edits and deletions recalculate totals. |
| UC-07 — Review calendar history (US-07) | User selects a date, such as 1 October 2026. | The interface displays that user's meals and calorie/macronutrient totals for that date. | A date without records shows an empty state and no unrelated records. |
| UC-08 — Record blood values (US-08) | User selects a supported marker and supplies value, unit and test date. | Record persists with its reference flag. Vitamin D at 14 ng/mL against configured 30–100 ng/mL is LOW in FT-08. | Invalid measurements or incompatible units are rejected or identified for correction. |
| UC-09 — Explain a blood result (US-09) | User owns a recorded result and requests insight. | Educational text appears with a non-diagnostic disclaimer. | Unavailable AI produces the defined fallback; another user's result cannot be accessed. |
| UC-10 — Ask the assistant (US-10) | User has relevant profile/goal data and submits a wellness question. | Context and retrieved knowledge inform the response; a snack request with 220 kcal remaining receives a suggestion within that allowance. | Missing optional context is handled without invented personal facts; model timeout or HTTP 503 shows the fallback. |

Examples in this section are acceptance fixtures from the project artifacts, not general clinical guidance. Alternative flows not explicitly stated in a user story are derived from the WBS and data/security requirements.

## 7. Business rules and calculation policies

| ID | Rule |
|---|---|
| BR-01 | BMI = weightKg / (heightCm / 100)². Height shall be positive; invalid numerical values shall not be used in calculations. |
| BR-02 | BMR for the existing male formula = 10 × weightKg + 6.25 × heightCm − 5 × ageYears + 5; for the existing female formula, replace +5 with −161. Handling of other or unspecified inputs requires a team decision. |
| BR-03 | Maintenance calories = BMR × configured activity multiplier. Exact supported levels and multipliers remain to be confirmed. |
| BR-04 | Goal target = maintenance calories + configured adjustment: negative for loss, zero for maintenance and positive for gain. Adjustment values shall be tied to an explicit strategy/intensity configuration. |
| BR-05 | Daily consumed calories are the sum of that user's meal calories for the selected date. Remaining calories = applicable daily target − consumed calories. Over-target display and historical-target policy remain to be confirmed. |
| BR-06 | Meal categories include breakfast, lunch, dinner and snacks. Quantities and nutrient values shall retain their units. |
| BR-07 | At least one qualifying meal or weight log establishes activity for a day. Consecutive qualifying days increment the streak; a missed full day resets it. The proposed calendar-day interpretation in Section 12 resolves the source's mixed rolling-window/calendar-day wording. |
| BR-08 | Blood-value flags use the configured reference interval for the marker and unit. Proposed boundary policy: below lower bound is LOW, above upper bound is HIGH and inclusive bounds are NORMAL. |
| BR-09 | Reference flags and AI explanations are educational. Blood-result insight shall include the non-diagnostic disclaimer. |
| BR-10 | User identity shall be derived from verified authentication; request-supplied IDs shall not override ownership authorization. |
| BR-11 | Personalized recommendations shall use the authenticated user's actual available context and shall not substitute another user's data or invented measurements. |

The source specifies example reference intervals but does not establish a complete marker catalogue. A supported catalogue, units and reference provenance must be configured before release.

## 8. Data requirements

The following is a logical data specification, not a fixed physical schema. Hasan and Ufkun shall implement the schema and migrations through task B.

| Entity / record | Required information | Relationships and integrity |
|---|---|---|
| Application user | Internal identifier and Firebase identity link | Unique identity link; related records belong to one user |
| Health profile | Age, height, weight, gender, activity level | Associated with its owner; valid calculation inputs |
| Weight goal | Strategy, target weight and active calorie target | Owned by user; active goal drives current target |
| Weight entry | Weight and recorded date/time | Owned by user; supports ordered historical queries |
| Meal entry | Date, category, food, quantity/portion, calories and available nutrients | Owned by user; contributes to date-filtered totals |
| Diet plan | Owner, planned dates/meals and goal association | Supports calendar and personalized diet views |
| Biomarker definition | Marker, unit, reference bounds and reference metadata | Used for compatible result classification |
| Blood-test result | Owner, marker, value, unit and test date | References a supported marker; supports trends |
| Knowledge chunk | Content, source metadata and embedding/index reference | Supports RAG retrieval and attribution |
| Conversation context | User question, bounded relevant records and retrieved passages | User-isolated; persistence and retention policy remain to be decided |

The system shall preserve historical entries, enforce valid relationships and prevent unauthorized cross-user queries. Dates shall be stored and interpreted consistently. Cached or computed totals shall remain consistent with their underlying records. Nutrient intake units and laboratory concentration units shall not be aggregated together.

## 9. External and internal interfaces

### 9.1 User interfaces

The frontend shall provide registration/login, profile setup/settings, a metrics dashboard, goal selection, weight/progress views, meal entry, a diet calendar, blood-result entry/history, micronutrient overview and assistant chat. Forms shall present validation feedback; data-dependent views shall support loading, empty, success and error states. Navigation shall respect authentication state.

### 9.2 Candidate REST contracts

The following candidate contracts are shared by the report and tests. Unit-bearing fields `heightCm`/`weightKg` and activity value `moderately_active` are canonical. Test identities come from verified sessions, not request-supplied ownership IDs. Full enums, validation ranges and contracts remain implementation decisions in Section 12.

| Method and candidate path | Purpose | Specified result / fields |
|---|---|---|
| `POST /api/auth/register` | Register user | HTTP 201; `userId`, `token` |
| `PUT /api/users/profile` | Update health profile | HTTP 200; saved fields including `weightKg` |
| `POST /api/progress/log-weight` | Record weight | HTTP 200; `streakCount`, `lastLogDate`; request `weightKg`, `date` |
| `POST /api/nutrition/meals` | Add meal | HTTP 201; `consumedCaloriesToday`, `remainingCaloriesToday` |
| `GET /api/nutrition/calendar?date=YYYY-MM-DD` | Retrieve date-specific meals | HTTP 200; `meals` array and calorie/macronutrient `totals` |
| `POST /api/health-metrics/blood-tests` | Record biomarker | HTTP 201; `flag` |
| `GET /api/health-metrics/blood-tests/{id}/insight` | Generate educational insight | HTTP 200; `insightText`, `disclaimer` |
| `POST /api/ai/assistant/chat` | Submit assistant question | HTTP 200; `reply`, structured `recommendations` with calories per complete suggested snack |

The candidate read-only metrics path is `GET /api/health-metrics/metrics`; NFT-01 benchmarks it alongside `/api/users/profile` and `/api/nutrition/meals`. Additional login/session, goal, history, meal-edit/delete and diet-plan contracts shall be defined during task A and implemented in their component tasks. API errors shall distinguish invalid input, absent authentication, denied ownership and unavailable dependencies. Firebase token verification shall govern protected calls; password authentication remains delegated to Firebase.

### 9.3 Service interfaces

Firebase integration shall provide registration/session identity and token verification. PostgreSQL access shall occur through backend repositories. The LLM gateway shall handle request limits, timeouts and failures. Retrieval shall return relevant passages with source metadata. Cloud configuration shall keep secrets separate from client bundles and source-controlled configuration.

## 10. Non-functional requirements

| ID | Requirement | Verification / origin |
|---|---|---|
| NFR-01 | Primary non-AI REST read/write requests shall achieve p95 response latency below 300 ms under the agreed test conditions. | NFT-01; benchmark environment, load and dataset to be recorded |
| NFR-02 | Unauthenticated or cross-user attempts to access/modify private health records shall be rejected with HTTP 401 or 403 as appropriate. | NFT-02; authorization/security checks |
| NFR-03 | Application logs, traces and monitoring shall not expose personally identifiable health data in plain text. | NFT-03; inspect logs and failure traces |
| NFR-04 | LLM timeout or HTTP 503 shall display an understandable unavailable-service message without a crash or hanging interface. | NFT-04; controlled failure scenario |
| NFR-05 | Forms and navigation shall support accessible interaction, readable feedback and responsive layouts. | WBS U; frontend review and interaction checks; formal conformance target remains open |
| NFR-06 | Unit/component verification and human code review shall accompany implementation; integrated regression shall verify cross-feature behavior before release. | WBS A/I/J/K |
| NFR-07 | Migrations and deployment configuration shall be reproducible through version control and CI/CD. | WBS B/Q/P |
| NFR-08 | Production shall use HTTPS and protected secret configuration and provide monitoring, health checks, backups and a verified rollback/restore procedure. | WBS Q/P/Z |
| NFR-09 | RAG and personal-context processing shall preserve data isolation, provide source metadata and be evaluated for relevance and educational safety. | WBS R/G/H/J |

AI generation latency is not assigned the non-AI 300 ms target. AI timeout values, throughput, deployment availability and backup recovery objectives are not quantified by the source baseline and remain open decisions.

## 11. Traceability and verification

FT identifiers refer to the acceptance scenarios in the test specification and their corresponding scenarios in the functional test file. NFT identifiers refer to documented non-functional scenarios. This report records expected verification, without asserting execution results. The functional file requires the implementation-backed Jest harness documented in the test specification; no backend or runnable test setup is currently present. Canonical fixtures now match the report. Negative flows and derived checks below still require implementation and evidence, so ten success-path tests alone are insufficient.

| User story / scope | Requirement IDs | Existing verification reference | Implementation tasks / owners |
|---|---|---|---|
| US-01 Accounts | FR-01–03 | FT-01; NFT-02 | C — Musa, Ege, Hasan |
| US-02 Profile | FR-04–05 | FT-02; NFT-02/03 | C — Musa, Ege, Hasan |
| US-03 Metrics | FR-06–08, FR-10 | FT-03 | D — Saltuğ, Hasan |
| US-04 Goals | FR-08–10 | FT-04 | D — Saltuğ, Hasan |
| US-05 Progress | FR-11–13 | FT-05 | F — Musa, Hasan |
| US-06 Meals | FR-14–15 | FT-06 | X/E — İlayda, Ufkun |
| US-07 Calendar | FR-16 | FT-07 | X/E — İlayda, Ufkun |
| US-08 Blood tracking | FR-19–21 | FT-08 | V — Hasan, Ege |
| US-09 Blood insight | FR-22, FR-28 | FT-09; NFT-04 | V/L/G/H — Hasan, Ege, Musa, Ufkun |
| US-10 Assistant | FR-23–29 | FT-10; NFT-02/04 | L/R/G/H — Musa, Ufkun, Hasan, Ege |
| Diet planning and micronutrients | FR-17–18 | Derived acceptance: persist/reload plans; verify available nutrient totals and separate blood units | E/V/H |
| Database and integration | FR-30, FR-32 | Derived acceptance: migrations, ownership, persistence and complete user journey | B/I — Hasan, Ufkun, Musa and component owners |
| UI foundation | FR-31 | Derived acceptance: responsive forms, navigation and state feedback | U/X — Saltuğ, Ege, İlayda |
| Delivery platform | FR-33–34 | Derived acceptance: CI build, staging release, migration, smoke, backup/restore and rollback | Q/P/Z — Ufkun, Musa, İlayda |
| Performance | NFR-01 | NFT-01 | J/K — İlayda, Ufkun and affected component owners |
| Security and privacy | NFR-02–03 | NFT-02/03 | C/G/J/K — Ege and backend/AI owners |
| AI resilience | NFR-04 | NFT-04 | L/H/J/K — Musa, Ege, Ufkun |
| UI quality | NFR-05 | Derived UI acceptance checks | U/X and feature frontend owners |
| Verification and reproducibility | NFR-06–07 | Derived review, automated checks and clean-environment migration | A/B/Q/I/J/K |
| Production operations | NFR-08 | Derived deployment, smoke and recovery checks | Q/P/Z |
| Retrieval/context quality | NFR-09 | Derived retrieval, attribution and context-isolation evaluation | R/G/H/J |

Derived checks identify acceptance work from the diagrams; they are not presented as additional test cases already existing in the repository.

## 12. Assumptions and decisions to confirm

| Topic | Source context | Proposed handling / unresolved decision |
|---|---|---|
| Implementation dates | Gantt dates were proposed against the charter deadline. | Use Section 13 as the planning baseline, subject to team confirmation. |
| Streak date policy | User stories mention both a rolling 24-hour window and calendar days. | Proposed: use calendar days in one configured user/application timezone, increment once per day and reset after a missed full day. Timezone selection remains open. |
| Calorie adjustment | Canonical FT-04 fixture is 2400 − 300 = 2100 with `weight_loss_mild`. | Confirm the complete strategy/adjustment configuration and minimum-target policy. |
| Activity naming | Canonical fixture uses `moderately_active`. | Confirm the full enumeration and multiplier table. |
| Field naming and API paths | Section 9 and all tests now share unit-bearing fields and namespaced paths. | Complete remaining request/response schemas during A. |
| Biomarker fixture | Canonical FT-08 input is 14 ng/mL against configured 30–100. | Fixture is educational test data; actual reference provenance requires confirmation. |
| Blood references | Example intervals exist, but a complete catalogue and provenance do not. | Confirm markers, units, reference metadata and boundary policy before release. |
| Historical calorie targets | Sources require historical meals but do not specify target versioning. | Decide whether date views use a stored historical target or the current target; label the chosen behavior. |
| Diet planning | Scope includes plans and recommendations without a full editing workflow. | Proposed baseline: create, save and retrieve dated meal plans; confirm detailed editing behavior and recommendation constraints. |
| Micronutrient input | Scope includes vitamins/minerals and blood values. | Confirm available dietary nutrient fields and catalogue; distinguish intake from concentration measurements. |
| Runtime AI | Gemma/Qwen, RAG and vector retrieval are specified generally. | Select model, hosting, embedding model, vector store, knowledge sources, context limits and request timeout. |
| Performance conditions | p95 < 300 ms is specified without load details. | Record staging hardware, request mix, concurrency, dataset and measurement boundaries before benchmarking. |
| Retention and recovery | Backups and private records are included without retention/recovery targets. | Confirm record/conversation retention, backup frequency and recovery objectives. |

These decisions refine implementation details without expanding the charter's product scope. Changes to scope or the final deadline require product-owner review.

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
| E | Meals, nutrition, plans and calendar | İlayda, Ufkun | 2026-11-01 | 2026-11-06 | 6 | D, X, R |
| V | Blood and micronutrient module | Hasan, Ege | 2026-11-01 | 2026-11-06 | 6 | D |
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
| WP-03 / D / V / E | Calculations — Saltuğ; health metrics/references — Hasan; nutrition research — İlayda | Versioned formula, reference and nutrition decisions with sources recorded by owners |
| WP-04 / A | Architecture, AI development pipeline — Musa; human review by contributors | Prompt evaluations and reviewed AI-assisted code/tests in pull requests |
| A / Q | Git branching/versioning, CI/CD and cloud — Ufkun | Branch/review policy, reproducible build and release tags |
| J / WP-05 | Unit/functional testing, coverage, performance — İlayda | Coverage and benchmark evidence; testing report 22 November |
| J / WP-05 | Security testing, SonarQube, penetration testing — Ege | Staging security results and defect/regression evidence |
| WP-06 / I / Z | Project management, integration and delivery — Musa; team supports | Risks/decisions, milestone tracking, code freeze 30 November; presentation TBA |

WP-01–WP-06 are part-time project activities shown in the Gantt, with component responsibilities already allocated in the implementation network. Owners must account for this effort when validating PERT estimates. No additional course deadline or completion claim is inferred.

## 14. Release acceptance

The final release shall satisfy the following conditions:

1. In-scope features are integrated across frontend, backend, persistence, authentication and AI services.
2. The expected outcomes for US-01–US-10 and FT-01–FT-10 are verified against the implemented system.
3. NFT-01–NFT-04 are verified, with performance conditions recorded and security/privacy controls confirmed.
4. Diagram-derived features, including diet plans, micronutrient views, RAG, source attribution and deployment operations, meet their derived acceptance checks.
5. Relevant corrections receive regression verification and the team produces a verified release candidate.
6. Production migrations, HTTPS, configuration, health checks, monitoring, backups and rollback/restore checks succeed.
7. Production smoke verification completes and the complete codebase is tagged/frozen by 30 November 2026, 23:59.

No test execution result, completed deployment or team approval is asserted by this draft. Confirmation of the open decisions in Section 12 establishes the detailed implementation baseline.



## 15. Analysis reconciliation - 16 October 2026

The [Requirement Analysis Report](analysis/requirement_analysis_report.md) and [behavioral model catalogue](analysis/behavior/README.md) analyze UC-01-UC-10 and supporting diet-plan/knowledge-ingestion processes against the supplied [domain model](analysis/data/domain-model.puml), [E-R diagram](analysis/data/er-diagram.puml) and [constraints](analysis/data/er-diagram-notes.md). Existing numbered requirements and acceptance fixtures are retained.

The following refinements come from those data artifacts. A profile's current weight is represented by a dated WeightMeasurement, not a weight attribute in HealthProfile. HealthProfile stores birthDate, whereas the current API/story accepts age; the mapping remains unresolved and an exact birth date must not be inferred from integer age. ProgressTracker holds title/start/end dates only; weight trends and streaks use log history rather than invented tracker check-ins. FR-17 saved plans are explicitly requested AI-generated three-week plans: exactly 21 distinct week/day records (weeks 1-3, seven weekdays), at least one planned meal per day, older plans retained, and no automatic repetition/regeneration. Planned meals are intentions and never actual consumption merely because a plan was saved.

The data diagrams do not yet represent Firebase identity links, actual meal/nutrient logs, blood-result/reference structures, persisted calorie-target policy or retrieval records. Diet-plan goal linkage, weekday/date mapping, required display-name handling and status vocabularies also need design decisions. These remain required follow-up work (analysis D-01-08), not evidence that those requirements were removed or implemented. The supplied diagrams are therefore a partial data baseline rather than complete schema coverage.


### Analysis and design companion artifacts (17 October 2026)

The [Requirement Analysis Report v1.1](analysis/requirement_analysis_report.md) now includes [context and Level 1 DFDs](analysis/behavior/dfd.md) alongside the activity diagrams, and links the [interactive frontend mockup](analysis/UI%20mockup/index.html) with its [requirement mapping and design handoff](analysis/UI%20mockup/README.md). These address instructor feedback and start iterative UI design independently of `feat/Homepage-ui` implementation. They do not change the v1.2 requirements baseline or constitute completed application acceptance tests. The existing PDF is the v1.2 specification snapshot; this appended companion-artifact index is maintained in Markdown.

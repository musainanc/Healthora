# Healthora - Requirement Analysis Report

| Document field | Value |
|---|---|
| Version | 1.1 |
| Date | 17 October 2026 |
| Baseline | Requirement Specification Report v1.2 plus analysis reconciliation notes |
| Status | Analysis draft for review; data-model completion and policy decisions remain open |

## 1. Purpose, scope and evidence

This report analyzes how Healthora's requirements execute and how those flows relate to its conceptual and persistent data. It covers all ten existing use cases, explicit diet-plan generation/saving and knowledge ingestion. Healthora remains a web application for personal wellness tracking and educational assistance. Medical diagnosis, prescriptions, emergency monitoring, wearables and external laboratory integration remain outside scope.

The sources are the [Requirement Specification Report](../diagrams/requirement_specification_report.md), [user stories](../diagrams/user_stories.md), [system use cases](../diagrams/healthora-use-cases.puml), [assistant detail](../diagrams/healthora-assistant-use-cases.puml), [test specifications](../diagrams/test_specifications.md), [domain model](data/domain-model.puml), [E-R diagram](data/er-diagram.puml) and [E-R constraints](data/er-diagram-notes.md). The [behavioral model catalogue](behavior/README.md) supplies execution-flow analysis, supplemented by [context and Level 1 DFDs](behavior/dfd.md). A separate [interactive frontend mockup](UI%20mockup/index.html) and [design handoff](UI%20mockup/README.md) begin the UI/UX design deliverable.

The requirements report governs existing FR, NFR, BR and UC identifiers. The supplied domain and E-R diagrams are partial draft data models: their concrete structures are analyzed as supplied, and missing coverage is identified rather than described as already modeled. The reconciliation appendix in the requirements report distinguishes data-derived refinements from unresolved changes. No implementation, schema migration, clinical-reference approval or successful application test execution is asserted.

## 2. Behavioral modeling choice and system boundaries

PlantUML activity diagrams describe action order, validation decisions, conditional outcomes and service failures. In response to instructor feedback, a separate logical data-flow model is now included: a context diagram (process 0) and a balanced Level 1 decomposition with five processes and five logical stores. Activity diagrams are not presented as a substitute for BPM or DFD notation. The [DFD source and traceability](behavior/dfd.md), [context view](behavior/dfd-context.svg) and [Level 1 view](behavior/dfd-level-1.svg) complement the existing use-case, domain and E-R diagrams. The DFD distinguishes external entities, transformations, named data flows and internal stores, including proposed stores needed to close existing schema gaps.

UC-01 begins with a visitor or an existing user. UC-02-UC-10 and BP-11 require an authenticated user. The backend verifies Firebase identity, derives the application user and enforces ownership on every protected read/write. Firebase Authentication and the LLM service are external participants. PostgreSQL repositories, retrieval, context construction and the ingestion pipeline are internal responsibilities. BP-12 represents internal ingestion of approved sources; it does not add an administrator UI or a new actor requirement.

Each model includes its initiating action, principal processing and meaningful alternatives. Protected diagrams share an access guard. Record-specific authorization is checked when resolving records. Invalid input is rejected before mutation. A failed database operation returns an understandable error without claiming success; related writes and dependent aggregate changes must be atomic. This common failure convention applies to every persistence action even where the diagram omits a repeated branch.

## 3. Requirement-to-behavior-to-data traceability

UC, US and FT numerical suffixes correspond for UC-01-UC-10. BP identifiers are supplemental business processes and do not renumber the existing baseline. Existing FT references are acceptance specifications, not evidence that all modeled alternatives have executable tests.

| Model | Requirement coverage | Data dependency and supplied coverage | Verification reference |
|---|---|---|---|
| [UC-01: Register and authenticate](behavior/uc-01-authentication.puml) | FR-01-03 | User / users; identity link missing | FT-01; NFT-02 |
| [UC-02: Manage health profile](behavior/uc-02-profile.puml) | FR-04-05, FR-32 | HealthProfile / health_profiles; WeightMeasurement / weight_measurements | FT-02 |
| [UC-03: View metabolic metrics](behavior/uc-03-metrics.puml) | FR-06-08, FR-10 | HealthProfile and WeightMeasurement; computed metrics | FT-03 |
| [UC-04: Set weight goal](behavior/uc-04-weight-goal.puml) | FR-08-10, FR-32 | WeightGoal / weight_goals; target storage incomplete | FT-04 |
| [UC-05: Track progress and streaks](behavior/uc-05-progress.puml) | FR-11-13 | WeightMeasurement, WeightGoal, ProgressTracker; meal log missing | FT-05 |
| [UC-06: Log and maintain meals](behavior/uc-06-meals.puml) | FR-13-15, FR-18, FR-32 | Actual meal/nutrient entities missing | FT-06 |
| [UC-07: Review calendar history](behavior/uc-07-calendar.puml) | FR-16 | Actual meal entities missing; not PlannedMeal | FT-07 |
| [UC-08: Record blood values](behavior/uc-08-blood-values.puml) | FR-19-21 | Biomarker and blood-result entities missing | FT-08 |
| [UC-09: Explain a blood result](behavior/uc-09-blood-insight.puml) | FR-22, FR-28-29 | Owned blood result missing; transient insight | FT-09; NFT-02/04 |
| [UC-10: Ask the assistant](behavior/uc-10-assistant.puml) | FR-23-29 | Available owned records plus proposed missing records; retrieval index | FT-10; NFT-02/04 |
| [BP-11: Generate and save diet plan](behavior/bp-11-diet-plan.puml) | FR-17, FR-27-30 | DietPlan / diet_plans; DietPlanDay / diet_plan_days; PlannedMeal / planned_meals | Derived plan acceptance |
| [BP-12: Ingest approved knowledge](behavior/bp-12-knowledge-ingestion.puml) | FR-25, FR-29 | Knowledge passages, sources and index missing | Derived retrieval acceptance |

FR-30 and FR-32 also apply across persistence and dependent views. FR-31 applies to validation, loading, empty and error states in all interactive models. FR-33-34 concern build/release operations; they are retained in the requirements report and are outside the user-process diagram set. No numbered use case is omitted. NFR-01 performance is cross-cutting, NFR-02-03 govern access and logging, NFR-04 governs AI failure paths, NFR-05 governs UI feedback, NFR-06-08 govern verification and delivery, and NFR-09 governs retrieval and context isolation.

## 4. Execution-flow analysis

### 4.1 Accounts and profile: UC-01-UC-02

Registration creates a Firebase identity, resolves its application user, establishes a session and redirects to profile setup. Login authenticates an existing identity. Invalid credentials deny access; application-account setup failure cannot be reported as successful registration. Logout ends local session access; server-side revocation policy remains unspecified. Registration spans two systems, so identity-link uniqueness, idempotent retries and reconciliation after partial setup require design work (D-01).

Profile reads combine the user's HealthProfile with their applicable WeightMeasurement. The requirements/API accept age and weight, while the supplied model stores birthDate in HealthProfile and dated weight separately. A profile save must preserve the external contract while applying a confirmed age/date mapping and atomically storing the measurement. Success refreshes metrics, goal-derived targets and assistant context. Invalid input leaves saved data intact. The age mapping is unresolved; an integer age alone does not uniquely determine a birth date (D-02).

### 4.2 Metrics, goals and progress: UC-03-UC-05

Metrics require valid height, weight, age and a supported formula input. BMI uses weightKg / (heightCm / 100)^2. BMR follows specification BR-02; maintenance calories apply the configured activity multiplier. Missing inputs lead to profile correction instead of fabricated estimates. Classification thresholds, unsupported gender/formula handling and full activity multipliers require confirmation.

Goal setting validates the loss/maintenance/gain strategy and target, computes maintenance plus configured adjustment, and saves the active goal/target while retaining older goals. The current E-R model has no calorie-target, adjustment or effective-date attributes, so reproducible target persistence and historical comparisons remain a schema gap (D-03). A current target should be refreshed when relevant profile inputs change; how historical targets behave remains open.

Progress reads dated weights and the active goal. Streaks derive from qualifying meal or weight dates under the proposed configured-timezone calendar policy: one increment per day, no increment merely from opening a dashboard, and reset after a missed full day. Empty histories require an empty state. ProgressTracker stores only a user-defined title and date interval. It does not contain numeric targets, check-ins or streak state; these must not be inferred from that entity. Its optional creation path validates endDate >= startDate (D-04).

### 4.3 Actual nutrition and calendar: UC-06-UC-07

Meal creation/editing validates date, meal category, food, positive portion and nutrient values; deletion applies only to an owned entry. Each successful mutation recalculates calories and available nutrients for the affected day, then refreshes relevant views/context. Editing an entry's date affects both its old and new day. Remaining calories equal the applicable target minus consumption. Negative balances and historical-target presentation require an explicit policy.

Calendar reads filter by both authenticated owner and selected date. A day without entries yields an empty list and zero consumed totals, never another day's records. Available dietary vitamins/minerals contribute to an intake overview; blood concentrations are different quantities. These flows require actual consumption records that do not exist in the supplied models (D-05). PlannedMeal describes intended food and cannot substitute for a logged meal or contribute to consumption totals by itself.

### 4.4 Blood results and explanations: UC-08-UC-09

A blood entry requires a supported marker, numeric value, compatible unit and test date. Classification compares against a configured compatible reference interval under an approved boundary policy. Unsupported units or absent reference configuration must prompt correction rather than produce a fabricated LOW/NORMAL/HIGH flag. Persisted results support dated history and educational trends; a flag is not a diagnosis. Neither marker definitions nor results are present in the supplied models (D-06).

A requested explanation resolves an owned recorded result before calling the LLM. A usable explanation includes a non-diagnostic disclaimer and advice to seek professional guidance. Missing/denied records cause no model call. Timeout, unavailable service or unusable output clears the loading state and displays the fallback. Explanations do not alter the measurement or its reference flag.

### 4.5 Assistant, diet plans and retrieval: UC-10, BP-11-BP-12

Assistant processing validates the question and builds bounded context from the authenticated user's available records. Missing optional facts are marked absent. Retrieval supplies approved passages and source metadata; retrieved text cannot override authorization or application controls. Applicable nutrition suggestions must fit the remaining allowance and active goal. Unusable service output or failed response checks produce a fallback. Context/index storage and conversation retention are not specified by the supplied data diagrams (D-07).

Diet generation occurs only on an explicit user request. Generated content is presented for review; a rejected proposal is not saved. Saving validates exactly 21 distinct day combinations across weeks 1-3 and the seven weekdays, with at least one PlannedMeal per day, and persists the aggregate atomically. Older plans remain history; reaching the end does not automatically repeat or regenerate the plan. Generation failure and incomplete output do not create partial saved plans.

BP-12 validates an approved knowledge source, retains provenance, chunks content, generates embeddings and publishes successfully indexed passages with source metadata. Invalid input and embedding/index failure do not become advertised retrieval content. Source approval procedure, ingestion triggers, index technology and update/versioning policy remain design decisions.

## 5. Structural data analysis and consistency decisions

### 5.1 Supplied conceptual and E-R correspondence

| Domain concept | E-R representation | Cardinality / interpretation |
|---|---|---|
| User | users | Owns profile, measurements, goals, trackers and plans; display name only in supplied model |
| HealthProfile | health_profiles | User 1 to profile 0..1; user_id is both PK and FK |
| WeightMeasurement | weight_measurements | User 1 to measurements 0..*; each measurement has weightKg and measuredAt |
| WeightGoal | weight_goals | User 1 to goals 0..*; goalType, targetWeightKg and status |
| ProgressTracker | progress_trackers | User 1 to trackers 0..*; title and date interval only |
| DietPlan | diet_plans | User 1 to plans 0..*; name, startDate, status and createdAt |
| DietPlanDay | diet_plan_days | Each plan contains exactly 21 days; each day belongs to one plan |
| PlannedMeal | planned_meals | Each day contains 1..* planned meals; each belongs to one day |

The conceptual model's exact 21-day multiplicity is represented in the E-R diagram by a mandatory-many relationship plus its label. The relationship symbol alone does not enforce exactly 21. Required columns and foreign keys enforce ownership links, but plan completeness requires aggregate validation in addition to range and uniqueness constraints.

The E-R notes require week_number in 1-3, a seven-value day_of_week enumeration and uniqueness of (diet_plan_id, week_number, day_of_week). These permit at most 21 combinations; saving must ensure all 21 exist. Each day must have at least one planned meal. A plan covers start_date through start_date + 20 days inclusive. The supplied assumption allows a non-Monday start; mapping week/day labels onto actual dates needs confirmation so implementations do not silently assume Monday alignment.

### 5.2 Reconciliation and remaining gaps

| ID | Finding | Analysis disposition / required follow-up |
|---|---|---|
| D-01 | users has no Firebase UID; display_name is required, but registration specifies only email/password. | Add a unique verified Firebase-to-user mapping in design and decide how required display names are obtained/defaulted. Do not derive ownership from an unverified request ID. |
| D-02 | Profile API/story uses age and weight; HealthProfile stores birthDate and no weight. | Treat weight as a dated WeightMeasurement. Confirm an age/birthDate contract before implementation; do not fabricate an exact birth date from age. Define latest/applicable measurement selection and tie handling. |
| D-03 | WeightGoal lacks persisted calorie target, adjustment/effective-date policy and active-goal uniqueness. | Extend schema/contracts for FR-09 or document an approved equivalent; enforce at most one active goal per user while keeping history. Decide target versioning and profile-change recalculation. |
| D-04 | ProgressTracker is a title/date container, while US-05 requires trends/streaks. | Keep tracker metadata distinct; derive trends from weights and streaks from qualifying log dates. No additional tracker check-in feature is implied. |
| D-05 | Actual meal logs, portions and nutrient values are absent. | Add user-owned actual-consumption structures and nutrient representation for FR-14-16/18. PlannedMeal remains plan text and does not count as consumption. |
| D-06 | Biomarker definitions, reference provenance and owned blood results are absent. | Add structures for FR-19-22, compatible units, reference metadata and result history. Confirm boundary rules and approved catalogue. |
| D-07 | Knowledge passages, sources, embeddings/index references and conversation policy are absent. | Define retrieval storage and context interfaces for FR-23-29. Context may be transient; do not assume stored conversations until retention is decided. |
| D-08 | Diet plan has no goal FK, calorie/nutrient fields or explicit date for each day. | Use available goal as generation context; goal linkage and structured nutrient validation need design decisions. Confirm weekday/date mapping; no unsupported stored goal association is claimed. |

These are explicit incompleteness findings, not removed requirements. The supplied data diagrams are retained unchanged so their draft scope and provenance remain reviewable. Completing D-01-03 and D-05-08 is necessary before claiming that the data models cover the final software. The report and behavioral models consistently mark these dependencies as unresolved rather than substituting unrelated entities.

## 6. Business rules and acceptance checks

Existing rules and example values remain governed by specification Section 7. The following checks connect those definitions to the new flows. They are verification obligations, not executed application results.

| Check | Expected observation |
|---|---|
| Metabolic fixture | 80 kg, 180 cm, age 25, male produces BMI about 24.69 and BMR 1805 kcal/day. |
| Goal fixture | Maintenance 2400 kcal with configured -300 adjustment produces 2100 kcal/day. |
| Nutrition fixture | Target 2000 kcal with one 450 kcal meal produces 450 consumed and 1550 remaining. Edit/delete recalculates affected dates. |
| Streak fixture | Four qualifying consecutive days followed by a fifth produce 5; another log on day 5 and repeated dashboard visits do not produce 6. Missed full days reset under the proposed date policy. |
| Calendar isolation | Selecting 2026-10-01 returns only the authenticated user's actual meals for that day; absent records yield an empty list. |
| Blood fixture | 14 ng/mL against the configured example 30-100 ng/mL interval produces LOW; incompatible units are rejected. This is a test fixture, not approved clinical guidance. |
| Insight safety | An owned result produces educational text with disclaimer; cross-user access is denied before generation. |
| Assistant fixture | A snack request with 220 kcal remaining produces a complete suggestion within 220 kcal; absent optional facts are not invented. |
| Plan completeness | Save/reload preserves all 21 distinct days and their meals. Missing/duplicate day or meal-free day is rejected without partial writes. Historical plans remain accessible to their owner. |
| Plan scheduling | Starting a plan never logs consumption; completing day 21 never triggers automatic regeneration. |
| Resilience and privacy | LLM timeout/503 clears loading and shows fallback. Unauthorized operations do not mutate records. Error logs do not expose personal health context. |
| Persistence failure | Failed profile aggregate or plan save shows no success and leaves no partial aggregate; retries avoid duplicate identity links or plan fragments. |

## 7. Quality and design implications

Token verification and owner filtering apply before personal data enters calculations, responses or LLM context. Sensitive health data must not appear in plain-text logs. Approved sources and retrieved references require provenance and isolation; this cannot be guaranteed by prompt wording alone. Loading/error/empty states and responsive accessible forms are acceptance obligations across the processes.

NFR-01's p95 below 300 ms applies to agreed non-AI REST conditions, not AI generation. Workload, hardware, dataset and measurement boundaries remain unconfirmed. Gateway timeouts must be bounded but have no approved numeric value yet. Persistence requires transactions for aggregate writes and reliable recalculation or invalidation of dependent views. CI/CD, migrations, HTTPS, backups, rollback and staging verification remain governed by FR-33-34 and NFR-06-08; these processes are not new user use cases.

## 8. Open decisions and readiness

In addition to D-01-08, the team must confirm supported formula inputs, BMI classifications, activity multipliers, strategy adjustments and calorie minimums; timezone/backdating/streak rules; target history and negative-balance presentation; biomarker units, provenance and inclusive boundaries; diet weekday/date mapping and status vocabularies; AI model, timeout, context limits and source approval; conversation retention; performance conditions and recovery objectives. These are inherited or data-derived decisions, not silently selected implementation values.

The behavioral set covers all current numbered use cases and the two meaningful supporting flows. Structural model coverage is partial, with the missing persistence requirements explicitly traceable above. Analysis can be reviewed now; complete data-design readiness requires closure of the listed schema and contract gaps. Product scope changes require team review; this document does not claim that such review has occurred.

## 9. Artifact verification

Repository checks verify that all ten UC models and both supporting models exist, their PlantUML blocks and decision/partition delimiters are balanced, report links resolve and referenced FR/US/FT identifiers exist in the baseline. The supplied domain and E-R sources remain unchanged. After correcting premature action terminators in seven behavioral models, all 12 behavioral diagrams were successfully rendered to SVG with the local PlantUML engine bundled with the VS Code PlantUML extension, using the Java runtime bundled with Android Studio. The original UC-04 source reproduced a syntax error before the correction. Rendering verifies parser acceptance; it does not establish runtime correctness or team approval of the modeled behavior. Application acceptance tests require the future implementation-backed harness; static artifact checks do not establish runtime correctness.


## 10. Frontend mockup and instructor-review response

The 17 October instructor review requested BPM or DFD in addition to the activity diagrams and identified the absent UI mockup deliverable. Version 1.1 adds context and Level 1 DFDs (Section 2) and a separate, inspectable [HTML/CSS/JavaScript UI mockup](UI%20mockup/index.html). An ongoing implementation branch, `feat/Homepage-ui`, does not substitute for the explicit design artifact. The mockup is maintained independently for iterative review and later frontend handoff; it is linked here without requiring all design screens to be embedded in the analysis document.

The design uses a mint/emerald palette, white rounded surfaces and Turkish copy, with sign-in, greeting, metrics and goal-setting screens. It includes a large Monday-first monthly calendar with date selection, navigation, dated meal history, daily totals and empty states. Four modules have interactive design screens: nutrition and meals (UC-06), weight progress (UC-05), blood results and educational explanations (UC-08–09), and the assistant with a 21-day plan-review flow (UC-10 / BP-11). Account/profile/goal screens cover UC-01–04. Calendar coverage maps to UC-07. Detailed route-to-requirement mapping and review steps are in the [mockup handoff](UI%20mockup/README.md).

This is a local prototype with fictional, in-memory data. Meal mutations refresh date-specific totals; planned meals remain distinct from consumption. AI replies, reference flags, calorie strategies, metabolic metrics and streaks are explicitly illustrative, with their limitations labeled. No real authentication, persistence, medical approval or AI integration is claimed. Water tracking is not introduced as an approved requirement. Open data/policy decisions in Sections 5 and 8 remain unresolved.

DFD Mermaid sources were converted reproducibly to PlantUML using `behavior/render_dfd.py`; both diagrams rendered successfully to SVG and PNG with the local PlantUML engine. The 7 context flows and 34 Level 1 flows preserve the same external boundary exchanges. PNG review confirmed the diagrams rendered; use the SVG at full size for the dense Level 1 model. Mockup JavaScript passed syntax and interaction smoke checks. No browser automation surface was available for visual/mobile verification, so responsive rendering and accessibility remain review obligations rather than completed application tests.

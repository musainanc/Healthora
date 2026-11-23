# Test Specifications for Revision 2

## 1. Functional acceptance scenarios

FT-01–FT-09 map by numeric suffix to US-01–US-09 and UC-01–UC-09. [User stories](user_stories.md) · [Requirements and traceability](requirement_specification_report.md#11-traceability-and-verification)

### FT-01: Account & Authentication (US-01 / UC-01)

Register with synthetic email and password credentials through Firebase, then use the issued ID token to bootstrap the application account. Verify one `app_users` row is resolved by the verified `firebase_uid` and the application ID is serialized as a string. Sign out, log in again and verify the same Firebase UID and application account can access the protected profile route. Sign out and verify that both a missing and an invalid Firebase ID token return 401 Unauthorized.

### FT-02: Health Profile (US-02 / UC-02)

Start with an authenticated account without a `user_profiles` row. Reading the profile returns an incomplete onboarding state. Create the profile with `birth_date` set to 2001-11-19, `height_cm` set to 180, and `sex_for_calculation` set to male. Verify the omitted `activity_level` and `dietary_preferences` are unset in storage. Update the height to 181 cm, set `activity_level` to `moderately_active` and set `dietary_preferences` to an exclusions array containing peanuts. Reload the profile and verify all five fields in storage and the response.

### FT-03: Metabolic Metrics (US-03 / UC-03)

Seed a profile without height or birth date, and seed a latest weight of 80 kg and an older measurement inserted later. The metrics read reports BMI and BMR as unavailable with missing inputs. Set height to 180 cm and `sex_for_calculation` to male. Use `birth_date` 2001-11-19 and local date 2026-11-19 in Europe/Istanbul to derive age 25. Verify BMI ≈ 24.69 and Mifflin-St Jeor BMR of 1805 kcal/day. Post a newer measurement of 81 kg and read the metrics again to verify BMI 25.00 and BMR 1815 kcal/day.

### FT-04: Weight Goal (US-04 / UC-04)

Set a weight_loss goal targeting 75 kg with 80 kg as the latest measurement. Verify `goal_type`, `target_weight_kg`, `goal_started_at` and `goal_start_weight_kg` in `user_profiles`. Record a newer weight of 79.8 kg, advance the clock and change the goal to maintenance at 80 kg. Verify the new start time and that the start weight is 79.8 kg. Advance the clock again and record a routine measurement of 79.5 kg. Verify the stored goal fields and both starting values survive the new measurement.

### FT-05: Weight History, Daily Adherence Check-in & Dynamic Streak (US-05 / UC-05)

Insert 80 kg at 2026-11-18T21:05:00Z and 79.8 kg at 2026-11-18T21:20:00Z in reverse order. Both count as measurements on 2026-11-19 in Europe/Istanbul and the history returns them in chronological order. Seed true check-ins for November 17 on the archived plan and November 18 on the current active plan, which started November 18. Leave earlier dates and today unanswered. Verify a read-time streak of 2, starting yesterday and crossing the plan boundary. A write for November 18 returns 422 and leaves the existing answer intact. Upsert `followed_plan` as true and then false for today. Verify a single row linked to the active plan and cycle day 2, with streaks of 3 and 0 respectively.

### FT-06: 21-Day Cyclic Diet Plan Generation & Management (US-06 / UC-06)

Request an AI proposal with the current BMR, `moderately_active` activity level, dietary preferences and active weight goal. Reject a malformed upstream proposal as 502 and leave persisted plans unchanged. A valid `cycle_21` preview has exactly days 1–21, at least one meal per day, and null for unsupplied calories, proteinG, carbsG and fatG. Verify the preview leaves persisted plans unchanged.

After previewing the proposal, record 81 kg to change the current BMR to 1815. Approve and save the proposal with `client_request_id` ft-06-save-01. Force a mid-save write failure and verify the parent and child writes roll back. Retry the save and verify one saved plan with its original `generation_context` and BMR of 1805, all days, all meals and SQL NULL for unsupplied nutrients. A repeat request with the same ID resolves to the same plan without another write.

Force a failure after archiving the old plan during activation and verify both states roll back. Activate the saved plan and verify it is the only active plan. Its start and effective dates are today's date in Europe/Istanbul. The previous plan becomes archived with `active_until` set to today, preserving historical check-ins. Submit today's check-in first as true, then false, and attempt to activate another saved plan after each answer. Each attempt returns 409 Conflict and preserves the plans and check-ins.

### FT-07: Cyclic Diet Calendar (US-07 / UC-07)

Select dates in Europe/Istanbul for a `cycle_21` plan starting 2026-10-01. Apply the zero-based formula in BR-05, `dayNumber = (calendarDaysSinceStart % 21) + 1`. Verify 2026-10-01 returns Day 1's meals, 2026-10-21 returns Day 21's distinct meals and 2026-10-22 returns the original Day 1 meals. The archived plan applies to those historical dates. At its exclusive end date, 2026-10-23, the calendar selects Day 1 of the replacement plan.

### FT-08: Transient Blood-Test PDF Interpretation (US-08 / UC-08)

Upload a synthetic blood-test PDF as multipart data in an owned `ai_conversations` thread. Verify extraction occurred during the request and compare the response with the controlled provider's educational, non-diagnostic explanation. Check for an explicit disclaimer that the explanation does not replace professional medical advice. Inspect `ai_messages` and verify the only new message is assistant text consisting of the explanation followed by the disclaimer, allowing whitespace differences. Verify the transcript excludes the raw extracted-text marker.

Inspect both processing boundaries immediately upon success and upon a simulated upstream 503 after extraction. Verify the backend and upstream retain zero PDF copies and zero extracted-text copies in each case. The failure returns 502 and leaves the transcript unchanged.

### FT-09: Conversational Wellness & Nutrition Assistant (US-09 / UC-09)

Send “Suggest an afternoon snack” in an owned conversation with existing history. Inspect the request to the controlled hosted LLM adapter for relevant history, the current profile, on-demand metrics, the active weight goal and the active `cycle_21` plan, including the relevant meal from today's cycle day. Verify `ai_messages` stores the user message and assistant reply in increasing sequence order with genuine source metadata when supplied.

Simulate upstream 503 and timeout through the real chat surface. Verify HTTP 502 Bad Gateway and 504 Gateway Timeout respectively, a retryable UI message, and the conversation and prior replies remaining visible. Retry each request with the same request ID and verify exactly one user and one assistant message per ID after recovery.

## 2. Non-functional acceptance scenarios

### NFT-01: Non-AI API Latency (NFR-01)

Benchmark implemented non-AI reads and writes such as GET and PUT `/api/v1/profile` and GET and POST `/api/v1/weights`. Record the staging dataset, request mix, concurrency and measurement window. Verify p95 is below 300 ms under the agreed conditions.

### NFT-02: Authentication and Ownership Isolation (NFR-02, BR-10)

Send missing, invalid and expired Firebase ID tokens to protected `/api/v1` routes and verify 401 Unauthorized. With two authenticated accounts, attempt to read or modify resources directly or through parent IDs, including a foreign plan via `/api/v1/nutrition/plans/:planId/activate` or a foreign thread via `/api/v1/ai/conversations/:conversationId/messages`. Compare each result with the same operation for an absent ID. Both must return the same 404 Not Found response. Verify body or query userId values cannot override the verified caller and that repository queries and RLS enforce direct and inherited ownership.

### NFT-03: Sensitive Health and PDF Telemetry (NFR-03)

Exercise `/api/v1/profile`, `/api/v1/nutrition/plans/proposals` and `/api/v1/ai/conversations/:conversationId/pdf` with synthetic health inputs and known input markers. Inspect application logs, traces and monitoring after success and failure. Verify redaction of authentication tokens, personally identifiable health data, raw PDF contents and extracted PDF text, including errors returned by the upstream adapter.

### NFT-04: AI Fallback and Recovery (NFR-04, FR-28)

Simulate an upstream 503 and an exceeded deadline for `/api/v1/ai/conversations/:conversationId/messages` and `/api/v1/ai/conversations/:conversationId/pdf`. Verify 502 and 504 respectively. Confirm the UI remains responsive, keeps the conversation visible and offers a usable retry. Verify immediate PDF and extracted-text cleanup on both failure paths.

## 3. Implementation-backed acceptance harness

[Planned functional acceptance scenarios](../../tests/acceptance/functional.scenarios.js) require the integration harness described below. Run them against the implemented application with isolated storage, a Firebase Auth emulator or dedicated test project, and a deterministic upstream AI stub. Use synthetic data only. The [current automated test plan](../testing/TEST_PLAN.md) identifies the executable client coverage and remaining release tests.

The test paths below follow the `/api/v1` namespace and shared conventions in [report Section 9.2](requirement_specification_report.md#92-shared-rest-contract). Where module contracts are pending, the paths, success codes and response field names are provisional fixture bindings. Keep the executable fixtures and this route table synchronized with approved module contracts.

| Route | Methods | Fixture inputs and response fields |
|---|---|---|
| `/api/v1/auth/bootstrap` | POST | Firebase bearer token, application userId |
| `/api/v1/profile` | GET, PUT | Profile fields in camelCase, GET returns profile and onboardingComplete |
| `/api/v1/metrics` | GET | currentWeightKg, bmi, bmrKcalPerDay, maintenanceKcalPerDay and targetKcalPerDay, with null for unavailable values |
| `/api/v1/profile/goal` | PUT | goalType and targetWeightKg |
| `/api/v1/weights` | GET, POST | weightKg and measuredAt, GET returns chronological measurements |
| `/api/v1/check-ins/today` | PUT | followedPlan, returns checkIn with the server-derived checkDate |
| `/api/v1/check-ins` | GET | Inclusive from and to dates, returns checkIns ordered by date |
| `/api/v1/progress` | GET | checkDate, todayStatus (unanswered, yes or no) and streakCount |
| `/api/v1/nutrition/plans/proposals` | POST | Explicit generation request, returns proposal with repeatMode, days and meals |
| `/api/v1/nutrition/plans` | POST | Approved proposal and clientRequestId, returns planId |
| `/api/v1/nutrition/plans/:planId/activate` | POST | Activate the saved plan identified by planId |
| `/api/v1/nutrition/calendar` | GET | Local date query parameter, returns planId, dayNumber and meals |
| `/api/v1/ai/conversations/:conversationId/pdf` | POST | Multipart pdf field, returns explanation and disclaimer |
| `/api/v1/ai/conversations/:conversationId/messages` | POST | message and requestId, returns reply |

Provide globalThis.apiClient with get(path, options) and post/put(path, body, options), returning { status, body }. Use the seeded caller's Firebase token by default. options.idToken overrides it, with null omitting authorization. options.query is encoded as the query string. options.multipart sends the supplied PDF as multipart data.

Provide globalThis.requirementsHarness with the following bindings.

- resetAndSeed(ftId, { now, timeZone }) resets application data, clocks and upstream controls and returns the fixture values in the table below. The default clock is 2026-11-18T21:30:00Z, which is already 2026-11-19 in Europe/Istanbul. setClock(now) advances the application and persistence clock during FT-04.
- firebase.register(credentials) and firebase.signIn(credentials) return { uid, idToken } from Firebase. firebase.signOut() ends that client session. firebase.currentSession() returns null when signed out.
- readAppUsers(uid), readProfile(), readCheckIns(), readPlans() and readMessages(conversationId) inspect committed database rows. Expose camelCase names, string IDs, numerics as numbers and timestamps as ISO-8601 UTC. Use deterministic ordering by ID for plans, local date for check-ins, and sequenceNumber for messages. Include nested committed plan days and meals, including nullable values, in readPlans().
- ai.setNextResult(name) controls only the next upstream invocation. invalidPlan supplies a malformed 20-day proposal, unavailable returns HTTP 503, and timeout exceeds the configured deadline. Reset to a deterministic valid result on the next invocation. ai.lastInvocation() reports the actual provider context. For FT-06, failNextPlanWrite(phase) triggers a one-shot error during the real transaction, after parent and at least one child have been written for save, or after archiving the previous active plan for activate.
- readPdfProcessing() observes the most recent request and reports extractedTextObserved plus current PDF and extracted-text copy counts on the backend and controlled upstream service. Inspect retained files and references at the end of each request without preserving the PDF or extracted text in test instrumentation.
- chat.send(conversationId, request) and chat.retry(conversationId, requestId) exercise the mounted chat surface and its retry control. Return the observed HTTP status, retryable state, active conversation ID, visible message contents and the displayed errorMessage on failure.

| Test | Seeded data and controlled results |
|---|---|
| FT-01 | Unused synthetic credentials and an unregistered Firebase identity. A signed-in account with no profile can access the protected profile read and see incomplete onboarding. |
| FT-02 | Authenticated account with no profile. An unset database value is returned as null by readProfile(). |
| FT-03 | Incomplete profile and latest 80 kg measurement. The older measurement has a later insertion time so measurement time determines the current weight. |
| FT-04 | Existing profile and a latest 80 kg measurement, with a different older weight. |
| FT-05 | No weights, two consecutive true check-ins ending yesterday across the archived and active plans, and no check-in today. Return archivedPlanId and activePlanId. |
| FT-06 | Canonical profile, an 80 kg measurement taken before the test clock, computed BMR of 1805, active goal, an active plan with historical check-ins but none today, and a different saved plan. Return activePlanId and otherSavedPlanId. The valid upstream proposal omits all four nutrients in its first meal. |
| FT-07 | Archived plan effective from 2026-10-01 up to 2026-10-23, and a replacement plan effective from 2026-10-23. Return archivedPlanId, activePlanId, dayOneMeals and distinct dayTwentyOneMeals. |
| FT-08 | Owned conversationId, syntheticPdf containing a known extractionMarker and a controlled educationalExplanation with a separate medical disclaimer. |
| FT-09 | Owned conversationId with prior history, the canonical profile, 80 kg current weight, active goal and activePlanId. Return activePlanMealTitle for a relevant meal on the current cycle day. The controlled provider returns sourceReferences identifying the seeded source it used. |

These scenarios are part of the release verification in report Section 11. The Python requirements validator checks cross-document consistency. Application acceptance requires the implemented endpoints and harness described above.

# Shared API Contract

**CMPE 331 / Healthora · Task 00 and G02**

These conventions govern the public interface between the frontend and the Express API. The [scope](SCOPE.md), [decisions](DECISIONS.md), [data model](DATA_MODEL.md), and [AI service contract](AI_CONTRACT.md) define the underlying behavior.

## Request and response conventions

- Mount application endpoints under `/api/v1`. Use `Content-Type: application/json` for JSON request bodies and responses. Document non-JSON requests, such as PDF uploads, in the owning module's endpoint contract.
- Protected requests use `Authorization: Bearer <FIREBASE_ID_TOKEN>`. Verify the Firebase ID token on the server, resolve its UID through `app_users.firebase_uid`, and use the resulting `app_users.id` for ownership checks. Treat any caller-supplied `userId` as untrusted data. Return the same `404` for an absent resource and a resource outside the caller's ownership.
- Use snake_case in PostgreSQL and camelCase in API JSON. Map fields explicitly at the API boundary and preserve units in names such as `weightKg` and `heightCm`.
- Keep every PostgreSQL `BIGINT` identifier and reference as a decimal string in JSON and in client state. Carry path and query identifiers as strings as well. Converting an ID to a JavaScript `Number` can lose precision even before the response is serialized. Firebase UIDs and client request IDs are separate string identifiers.
- Serialize calendar dates as `YYYY-MM-DD`. Preserve stored `DATE` values. To derive a day from an instant, resolve it in `Europe/Istanbul`. For day-based writes, resolve the local day once per operation. Serialize `TIMESTAMPTZ` values as ISO-8601 timestamps with an explicit UTC offset or `Z`.

Use these field names wherever an endpoint exposes the corresponding data. Each endpoint defines the fields it accepts and returns.

| PostgreSQL fields | API JSON fields |
| --- | --- |
| `id`, `user_id`, `plan_id`, `plan_day_id`, `conversation_id` | `id`, `userId`, `planId`, `planDayId`, `conversationId` |
| `firebase_uid`, `display_name`, `client_request_id` | `firebaseUid`, `displayName`, `clientRequestId` |
| `birth_date`, `start_date`, `active_from`, `active_until`, `check_date` | `birthDate`, `startDate`, `activeFrom`, `activeUntil`, `checkDate` |
| `created_at`, `updated_at`, `measured_at`, `goal_started_at` | `createdAt`, `updatedAt`, `measuredAt`, `goalStartedAt` |
| `height_cm`, `weight_kg`, `target_weight_kg`, `dietary_preferences` | `heightCm`, `weightKg`, `targetWeightKg`, `dietaryPreferences` |
| `day_number`, `plan_day_number`, `followed_plan` | `dayNumber`, `planDayNumber`, `followedPlan` |

For example, a measurement timestamp of `2026-12-31T21:00:00Z` corresponds to the Istanbul calendar date `2027-01-01`. The timestamp and the date keep their respective representations on the wire.

## Errors

Return failures as JSON using this envelope. `code` is a stable machine-readable identifier, `message` is safe for clients to display, and `details` contains safe structured information or `null`.

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "The request contains an invalid value.",
    "details": null
  }
}
```

| HTTP status | Shared meaning |
| --- | --- |
| `400 Bad Request` | A matched route could not parse its JSON body (`INVALID_JSON`), or Express could not decode a route parameter (`INVALID_PATH`). |
| `401 Unauthorized` | The Firebase ID token is missing, invalid, or expired. |
| `404 Not Found` | The resource is absent or outside the caller's ownership. Use the same response for both cases. |
| `409 Conflict` | The request conflicts with current state, such as a check-in targeting a plan that has changed. |
| `413 Content Too Large` | The request or upload exceeds the configured size limit. |
| `415 Unsupported Media Type` | The request or upload has an unsupported media type. |
| `422 Unprocessable Content` | The request is readable but fails field or domain validation. |
| `500 Internal Server Error` | An unexpected server error occurred. Return a generic client-safe message. |
| `502 Bad Gateway` | The upstream AI service failed or returned an unusable response. |
| `503 Service Unavailable` | The database readiness check failed. |
| `504 Gateway Timeout` | The upstream AI service did not respond within the configured deadline. |

## Integration points and contract tests

- Register feature routers in [`backend/src/app.js`](../../backend/src/app.js), the shared Express composition point. Keep route definitions in their owning modules and use [`ApiError` and `handleError`](../../backend/src/middleware/errors.js) for the common error envelope. When multiple branches need the app entry point, agree on the integration owner and coordinate the order of router registrations.
- The server loads its shared runtime configuration once at startup. `CORS_ALLOWED_ORIGINS` is a comma-separated list of exact HTTP(S) origins. An empty list grants no cross-origin access. CORS handles preflight `OPTIONS` requests before route matching and Firebase authentication. Actual protected requests always authenticate, including requests without an `Origin` header. Other unmatched methods and paths use `404 NOT_FOUND` without parsing a request body.
- Route frontend feature requests through the shared `src/services/apiClient.js` introduced by G04. It owns base URL, Firebase token forwarding, and common error handling. Keep feature-specific response handling in the consuming module.
- Reuse the synthetic [API contract fixtures](../../tests/fixtures/api-contract.json) in backend and frontend tests. The operational responses are checked against Express, the measurement example demonstrates camelCase and lossless IDs, and the date cases cover the Istanbul midnight boundary. The measurement example illustrates serialization for future endpoint contracts.
- Define or update an endpoint's contract immediately before implementing it. Record method, path, authentication, ownership, query or body fields, nullability, response status and payload, and applicable errors. Update the contract and its test data in the same PR as the endpoint change.

## Module ownership

| Owner | Modules |
| --- | --- |
| Hasan | H1–H6 |
| Ufkun | U1–U7 |

Complete each placeholder using the integration rules above. Infrastructure modules with no HTTP surface record that fact in their section.

### H1 — Data model

Schema contract established by the completed H1 deliverable. Record an HTTP surface here only if one is required. [Data model](DATA_MODEL.md)

### H2 — Firebase identity and application account

Both endpoints require a verified Firebase Bearer ID token and return `Cache-Control: no-store`. Authentication runs before JSON parsing. A `401` response includes `WWW-Authenticate: Bearer`. Extra fields in the request body or query have no effect on the caller or the account. The shared `400` and `413` rules apply to malformed or oversized JSON after authentication.

| Method and path | Request | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/v1/auth/bootstrap` | No body required. An empty JSON object is also accepted. | `200` with `{ "userId": "9007199254740993" }` on first use and on repeat. Creates the application account for the verified Firebase UID if absent. | `401 UNAUTHORIZED` for a missing, invalid, or expired token. `500 INTERNAL_ERROR` for unexpected verification or database failures. |
| `GET /api/v1/users/me` | No body or query parameters. | `200` with `{ "user": { "id": "9007199254740993", "firebaseUid": "synthetic-firebase-uid", "displayName": "Synthetic User" } }`. | The same `401` and `500` rules apply. `404 NOT_FOUND` when the verified UID has no application account. |

Bootstrap uses the unique `app_users.firebase_uid` and preserves the existing row on retries and concurrent calls. A new account stores the verified token's `name` claim when supplied and nonblank. `displayName` is `null` when absent. Both `userId` and `user.id` are string representations of the same PostgreSQL ID. Other protected modules can reuse `authenticateFirebase` to get `req.auth.firebaseUid` and `requireAppUser` to get the resolved `req.appUser.id`.

### H3 — Profile and weight history

All routes require a Firebase Bearer token and a bootstrapped application account. They return `Cache-Control: no-store`. The server scopes every read and write to the resolved account ID. Query parameters have no effect. PUT, POST, and PATCH require `Content-Type: application/json` and a JSON object containing only the documented fields.

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/v1/profile` | No body. | `200` with `{ "profile": null, "onboardingComplete": false, "currentWeightKg": null }` before the first profile save or measurement. `onboardingComplete` indicates whether a profile row exists. A profile can contain unset fields and weight is available independently. |
| `PUT /api/v1/profile` | Replace the editable profile fields with the supplied values. Omitted and explicit null fields are cleared. | `200` with the same envelope as GET and the saved profile. |
| `GET /api/v1/weights` | No body. | `200` with `{ "measurements": [], "currentWeightKg": null }` when empty. Otherwise returns all of the caller's measurements, oldest first. |
| `POST /api/v1/weights` | Required `weightKg` and optional `measuredAt`. An omitted timestamp defaults to the database statement time. | `201` with `{ "weight": { ... } }`. |
| `PATCH /api/v1/weights/:id` | One or both of `weightKg` and `measuredAt`. Omitted fields keep their saved values. | `200` with `{ "weight": { ... } }`. |
| `DELETE /api/v1/weights/:id` | No body. | `200` with `{ "id": "9007199254740993" }`. |

An existing profile has `userId`, `birthDate`, `heightCm`, `sexForCalculation`, `activityLevel`, `goalType`, `targetWeightKg`, `dietaryPreferences`, `goalStartedAt`, `goalStartWeightKg`, and `updatedAt`. Clients may write fields from `birthDate` through `dietaryPreferences`. `birthDate` must be a calendar date on or before today in Istanbul. `sexForCalculation` and `activityLevel` accept nonblank strings. `goalType` accepts `weight_loss`, `weight_gain`, or `maintenance`. Dietary preferences accept a JSON object or array. Valid height and weight values are positive JSON numbers up to `999.99` with at most two decimal places. Goal changes update the goal start timestamp and capture the current weight if present. Clearing both goal fields clears the start values. Repeating the same goal fields preserves the start values.

A weight has `id`, `userId`, `weightKg`, `measuredAt`, `createdAt`, and `updatedAt`. Timestamps are ISO 8601 instants with seconds, an explicit offset, and up to three fractional second digits. `measuredAt` cannot be in the future. Historical and multiple same-day entries are allowed. The history is ordered by `measuredAt`, then `createdAt`, then `id`, ascending. Current weight uses the latest row according to those same keys, regardless of the display order. The profile and history bindings follow [FT-02 and FT-05](../diagrams/test_specifications.md#3-implementation-backed-acceptance-harness).

Use `401 UNAUTHORIZED` for invalid authentication and `404 NOT_FOUND` for a missing application account or a valid measurement ID that is absent or owned by another user. After authentication and account lookup, writes return `415 UNSUPPORTED_MEDIA_TYPE` for a missing or unsupported Content-Type, `400 INVALID_JSON` for malformed JSON, and `422 VALIDATION_FAILED` for an invalid ID or a readable body with an invalid shape or field. The other shared parser and server errors apply.

### H4 — Current weight goal and health metrics

Both routes require a verified Firebase Bearer token and a bootstrapped account. They return `Cache-Control: no-store` and use only the resolved account ID. Query parameters have no effect.

| Method and path | Request | Success |
| --- | --- | --- |
| `PUT /api/v1/profile/goal` | JSON object containing only optional `goalType` and `targetWeightKg`. An omitted or null value clears that field. | `200` with the same profile envelope as `GET /api/v1/profile`. The update preserves non-goal profile fields. |
| `GET /api/v1/metrics` | No body or query parameters. | `200` with `currentWeightKg`, `bmi`, `bmrKcalPerDay`, `maintenanceKcalPerDay`, and `targetKcalPerDay`. Each unavailable value is `null`. |

Goal input types and start metadata follow H3. When the goal changes, capture the latest owned weight (or null) and set the start timestamp. Repeating the same goal preserves the starting values. Clearing both goal fields clears both starting values. A goal update requires an existing profile, which can be created through `PUT /api/v1/profile`.

Metrics are derived on each read from the owned profile and latest owned weight using the [H4 calculation rules](DECISIONS.md#g05--h4-calculation-rules). If the account has no profile, the current weight may still be available while the derived metrics are null. An incompatible goal direction suppresses the target estimate. A weight or goal change never rewrites saved or active plans.

Use the shared authentication and server errors. A missing account or a goal write before profile creation returns `404 NOT_FOUND`. The shared `400`, `413`, `415`, and `422` rules apply to goal writes.

### H5

Endpoint contract pending module implementation.

### H6 — Adherence streak and weight progress

`GET /api/v1/progress` requires a verified Firebase Bearer token and a bootstrapped account. It has no body, ignores query parameters, and returns `200` with `Cache-Control: no-store`. The shared `401` and `404` errors apply. Every read uses the resolved account ID.

The response includes `checkDate` (today in Istanbul as `YYYY-MM-DD`), `todayStatus` (`yes`, `no`, or `unanswered`), and `streakCount` (a nonnegative integer). The streak follows the [adherence rules](DECISIONS.md#adherence-streak) and is calculated on every read, including across plan changes.

The weight fields are `currentWeightKg`, `goalType`, `targetWeightKg`, `goalStartWeightKg`, `weightChangeKg`, `remainingWeightKg`, and `goalReached`. Current weight comes from the latest owned measurement using the H3 ordering. `weightChangeKg` is the current weight minus the measurement captured when the goal began, or null if either is unavailable. A weight-loss goal is reached at or below its target and a weight-gain goal at or above it. A maintenance goal is reached at its target and reports the absolute difference otherwise. `remainingWeightKg` is zero when reached. Both remaining distance and completion are null without a current measurement, goal type, or target. Weight entries and goal updates do not affect the adherence streak.

### U1 — Operational endpoints and migration runner

The migration runner is a CLI. Its inputs and directory boundaries are defined in the [data model](DATA_MODEL.md#u1-migration).

Both operational endpoints are public, take no request body or query parameters, and return JSON with `Cache-Control: no-store`.

| Method and path | Success | Failure |
| --- | --- | --- |
| `GET /api/v1/health` | `200` with `{ "status": "ok" }` when Express responds. It performs no database query. | Standard error envelope for unexpected server errors. |
| `GET /api/v1/ready` | `200` with `{ "status": "ready" }` when PostgreSQL answers `SELECT 1`. | `503 DATABASE_UNAVAILABLE` if the database check fails, with `details: null`. |

### U2 — Plan persistence and activation

All plan routes require a Firebase Bearer ID token and a bootstrapped account and return `Cache-Control: no-store`.

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/v1/plans` | Optional `beforeId`, a positive decimal BIGINT cursor. | `200` with `{ "plans": [...], "nextBeforeId": null }`. Returns up to 25 owned plan metadata records in descending numeric ID order, including saved, active, and archived plans. Pass the returned cursor as `beforeId` to read the next page. Invalid cursors return `422`. |
| `GET /api/v1/plans/:id` | Positive decimal BIGINT ID. | `200` with `{ "plan": { ... } }` including metadata and the original 21 ordered `days` with meals in saved order. Nutrition uses JSON numbers or `null`. Foreign and missing plans return `404`. |
| `POST /api/v1/plans` | JSON object with only `clientRequestId` (a trimmed nonblank string of up to 128 Unicode code points) and the approved `plan` (an object matching [Plan proposal v1](AI_CONTRACT.md#plan-proposal-v1)). | `201` with `{ "plan": { ... } }` for a new save. Returns `200` with the original plan's current metadata for a repeat request ID within the same account. The first save wins. |
| `POST /api/v1/plans/:id/activate` | Positive decimal BIGINT ID. No body. | `200` with `{ "plan": { ... } }`. Repeating activation of the current active plan returns it unchanged. After a same-day check-in, the plan becomes active with `startDate` and `activeFrom` set to the next Istanbul day, and the replaced plan still applies today. |
| `PATCH /api/v1/plans/:id` | Positive decimal BIGINT ID of an owned plan in any status. JSON object with only `title` (nonblank, up to 200 Unicode code points after trimming). | `200` with `{ "plan": { ... } }` metadata. Only the title changes. Status, version, dates, days, meals and check-ins are unchanged. Foreign and missing plans return `404`; an invalid ID, extra field or title returns `422 VALIDATION_FAILED`. A database without migration `002_allow_published_plan_rename.sql` still guards active and archived titles and returns `409 PLAN_RENAME_UNAVAILABLE`. |
| `DELETE /api/v1/plans/:id` | Positive decimal BIGINT ID of an owned plan in any status. No body. | `200` with `{ "id": "..." }`. Deletes the plan, its days and meals, and the check-ins recorded for it. |

The save route accepts JSON request bodies up to 2 MiB (2,097,152 bytes), including the `clientRequestId` and `plan` wrapper. Larger bodies return `413 PAYLOAD_TOO_LARGE`. This budget accommodates detailed 21-day plans with several meals per day and multibyte or escaped JSON text. Other endpoints keep their existing request limits.

Plan metadata includes `id`, `title`, `version`, `status`, `repeatMode`, `startDate`, `activeFrom`, `activeUntil` and `createdAt`. Effective dates are nullable. A save starts at version 1 with status `saved` and null dates. Activation uses the current Istanbul date, or the following date when there is already a check-in for today. The previous plan's exclusive end is the replacement's effective start. Existing check-ins are preserved.

The shared authentication, parsing and validation errors apply. A foreign or missing plan returns the shared `404`. Attempting to reactivate an archived plan returns `409 PLAN_NOT_SAVED`. A new save returns `422 PLAN_DIET_UNVERIFIED` when the server cannot verify the plan against the dietary constraints currently recorded for the caller.

### U3 — 21-day calendar

`GET /api/v1/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` requires a Firebase Bearer ID token and a bootstrapped account. It returns `200` with `{ "days": [...] }` and `Cache-Control: no-store`. Both query parameters are required Istanbul calendar dates. The range is inclusive and can span 1–62 days. Query validation uses `422 VALIDATION_FAILED` for missing, invalid, repeated or unsupported parameters, reversed bounds and longer ranges. The shared `401` and `404` rules apply.

The response has one entry per requested date in ascending order. Each entry contains `date`, `planId` (a decimal string), `dayNumber`, `calorieTargetKcal`, `proteinTargetG`, `followedPlan` and `meals`. Meals follow saved order and each exposes `mealType`, `title`, `description`, `portionDescription`, `caloriesKcal`, `proteinG`, `carbsG` and `fatG`. Missing optional meal fields and targets are null. A check-in for the applicable plan supplies `followedPlan` as `true` or `false`. An unanswered date has `followedPlan: null`. A date without a plan has `meals: []` and null for every field except `date`.

The calendar resolves the authenticated user's active and archived plans by effective local date, starting at the later of `startDate` and `activeFrom` and ending before `activeUntil` when present. A missing `activeFrom` falls back to `startDate`. If periods overlap, the latest effective start takes precedence, followed by the highest plan ID. Each date reads the original saved cycle day using the [21-day rule](DECISIONS.md#21-day-plan-cycle). Calendar reads neither write data nor call AI.

### H5 — Daily adherence check-ins

Both routes require a Firebase Bearer ID token and a bootstrapped account and return `Cache-Control: no-store`.

| Method and path | Request | Success |
| --- | --- | --- |
| `PUT /api/v1/check-ins/today` | JSON object with boolean `followedPlan` and optional `expected` containing both `checkDate` (`YYYY-MM-DD`) and `planId` (positive decimal BIGINT string). | `200` with `{ "checkIn": { ... } }` for both the initial answer and an update. |
| `GET /api/v1/check-ins?from=YYYY-MM-DD&to=YYYY-MM-DD` | Required inclusive Istanbul calendar dates spanning 1–62 days, using the calendar range validation rules. | `200` with `{ "checkIns": [...] }`, one entry per date in ascending order. |

A check-in contains `checkDate`, `planId` as a decimal string, `planDayNumber`, and `followedPlan`. `true` means Yes and `false` means No. For dates without a stored answer, history returns `checkDate` with null for the other three fields. History keeps the plan originally recorded for each answered date, including archived versions.

The write route derives today's Istanbul date once after taking the same owner lock as plan activation. It resolves the applicable plan and cycle day using the calendar rules. The calendar sends the displayed date and plan in `expected`. A mismatch, including a plan that no longer applies, returns `409 CHECK_IN_CONTEXT_CHANGED` before inserting or updating a row. The server always derives the write target. Unknown fields, invalid preconditions, query parameters, and non-boolean answers return `422 VALIDATION_FAILED`. Requests without `expected` return `409 CHECK_IN_NO_PLAN` if no plan applies. If today's existing answer belongs to a different plan, the API returns `409 CHECK_IN_PLAN_CHANGED` and preserves the answer. A plan switch after a same-day answer keeps that answer with its plan and starts the new plan on the next day.

### U4 — AI conversations and message history

All routes require a Firebase Bearer ID token and a bootstrapped account and return `Cache-Control: no-store`. Conversation IDs are positive decimal strings within the PostgreSQL BIGINT range. An absent or foreign conversation returns the shared `404 NOT_FOUND`. JSON writes require an object with only the documented fields. The shared authentication, parser and validation errors apply.

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /api/v1/ai/conversations` | JSON object with optional `title` (null or nonblank, up to 120 characters after trimming). | `201` with `{ "conversation": { ... } }`. |
| `GET /api/v1/ai/conversations` | No body. | `200` with `{ "conversations": [...] }`, most recently updated first, with descending ID as the tie-breaker. |
| `PATCH /api/v1/ai/conversations/:id` | JSON object with only `title` (null or nonblank, up to 120 characters after trimming). | `200` with `{ "conversation": { ... } }`. Renaming keeps `updatedAt`, so the list order still follows message activity. A foreign or missing conversation returns `404`. |
| `DELETE /api/v1/ai/conversations/:id` | No body. | `200` with `{ "id": "9007199254740993" }`. Deletion also removes its messages. |
| `GET /api/v1/ai/conversations/:id/messages` | Optional `afterSequence` (0 to 2147483647, default 0) and `limit` (1 to 100, default 25), as decimal integers. | `200` with `{ "messages": [...], "nextAfterSequence": null }`. Messages are ordered by ascending sequence and exclude the cursor position. `nextAfterSequence` is the last returned sequence when another page exists, otherwise null. |
| `POST /api/v1/ai/conversations/:id/messages` | Required `content` and `requestId`, nonblank strings up to 4,000 and 128 UTF-16 code units after trimming, respectively. Optional `locale` (`tr` or `en`, default `tr`). | `201` with `{ "userMessage": { ... }, "assistantMessage": { ... } }` for the first completed attempt, `200` for a successful retry or completed replay, and `202` when the same turn is already pending. |

A conversation exposes `id`, `title`, `createdAt` and `updatedAt`. A message exposes `id`, `conversationId`, `sequenceNumber`, `role`, `content`, `status`, `requestId`, `sourceReferences`, `createdAt` and `updatedAt`. Legacy rows may have a null `requestId`. `sourceReferences` is a list of approved `{ title, url }` citations or `null` when none are recorded. The user message is complete when accepted. The assistant message has empty content while pending or failed. Poll history from a cursor preceding a pending sequence to refresh its state.

Reusing a request ID within the same conversation with different normalized content returns `409 REQUEST_ID_CONFLICT`. A retry after a failed reply reuses the same two messages and sequence positions. A reply failure returns the shared `502` or `504`; if the conversation was deleted before finalization the request returns `404`. Without a configured reply adapter, a valid send to an owned conversation returns `503 CHAT_UNAVAILABLE` without writing messages. An interrupted process can leave a turn pending; reconciliation of interrupted generation attempts is outside this module.

### U5 — AI integration

G15 uses the U4 send and history endpoints. The backend reserves a turn and releases the SQL transaction before context retrieval or provider I/O. The reply and approved source metadata are finalized together. When the user clearly asks to create or change their meal plan, a fresh `201` or `200` reply may also include `"planRevision": { "changeRequest": "..." }` with a nonblank instruction of up to 1,000 Unicode code points. The field is not stored and is absent from replays and history. The client submits it to `POST /api/v1/ai/plan-proposals` only after the user chooses to prepare the change, starting from the open preview or plan, otherwise the active or newest owned plan, otherwise a new plan. The result is an unsaved preview that still requires approval. Keep the public `502 AI_UPSTREAM_FAILED` and `504 AI_TIMEOUT` error codes for provider and retrieval failures. Timeouts share the AI contract's 40-second retrieval and generation budget. When every model is rate limited, the turn fails with `429 AI_RATE_LIMITED`. The [AI contract](AI_CONTRACT.md) defines upstream chat and plan shapes, upload validation, and source metadata.

#### Chat messages with an attached lab PDF

`POST /api/v1/ai/conversations/:id/messages` also accepts `multipart/form-data`. The message has the same `content`, `requestId` and `locale` text fields as the JSON form, plus one `file` part typed `application/pdf`, up to 5 MiB and 10 pages. A PDF is never answered on its own: it is read only when the user sends a message with it. Authentication and ownership are checked before the upload is parsed. The recognised lab results and the report rows without personal rows, as defined in the [AI contract](AI_CONTRACT.md#transient-pdf-v2), go only to this turn's reply. The response, the stored turn, request-ID replays and retries follow the JSON form. The file, the report rows and the parsed results are not stored. The assistant's reply, which interprets the report and quotes its values, is stored like any other reply, and later turns of the conversation see the latest one as `earlierLabSummary` once it leaves the history window. A retry that must regenerate the reply sends the PDF again.

The G26 endpoints `POST /api/v1/ai/conversations/:id/pdf-insights` and `POST /api/v1/conversations/:id/pdf-insights` are removed. The chat client may show a temporary "PDF attached" note beside the user's message. The note is not stored.

| Status and code | Cause |
| --- | --- |
| `404 NOT_FOUND` | Nonexistent, deleted, or another user's conversation. |
| `413 PAYLOAD_TOO_LARGE` | The file exceeds 5 MiB. |
| `415 UNSUPPORTED_MEDIA_TYPE` | Wrong upload or PDF media type, or a missing `%PDF-` signature. |
| `422 VALIDATION_ERROR` | Invalid multipart form, for example no file, more than one file or an unknown field. |
| `422 VALIDATION_FAILED` | Invalid `content`, `requestId` or `locale`. |
| `422 PDF_ENCRYPTED` | Password-protected or encrypted PDF. |
| `422 PDF_PAGE_LIMIT` | More than 10 pages. |
| `422 PDF_NO_SUPPORTED_TESTS` | No supported test with a numeric result and no readable lab table, including image-only PDFs. |
| `422 PDF_UNREADABLE` | Malformed PDF. |
| `503 CHAT_UNAVAILABLE` | Chat replies are not configured. |
| `503 PDF_INSIGHTS_UNAVAILABLE` | PDF analysis is disabled on this server. Checked after ownership. |
| `504 AI_TIMEOUT` | The PDF could not be read within 15 seconds, or the reply timed out. |

Reply failures (`429 AI_RATE_LIMITED`, `502 AI_UPSTREAM_FAILED`, `504 AI_TIMEOUT`) follow the chat rules above.

#### AI request quotas

Each Express process limits a verified account to 20 new JSON chat generations or failed-turn retries, 6 owned multipart PDF upload attempts, and 10 plan proposal attempts in separate 60-second windows. A quota response is `429 AI_RATE_LIMITED` with `Retry-After` in whole seconds. Authentication, ownership checks, and disabled-service errors keep their existing behavior. Pending and completed JSON replays preserve their existing response status and do not consume a generation slot. PDF attempts use the upload quota before multipart parsing, including attempts that fail validation. A rejected request creates no turn or proposal. Multi-process deployments need shared quotas or an equivalent gateway limit.

### U6 — Unified dashboard

`GET /api/v1/dashboard` requires a Firebase Bearer ID token and a bootstrapped application account. It has no request body, ignores query parameters, and returns `200` with `Cache-Control: no-store`. The server uses only the resolved application account ID. The shared `401 UNAUTHORIZED`, `404 NOT_FOUND` and `500 INTERNAL_ERROR` responses apply.

| Response field | Shape and availability |
| --- | --- |
| `profile`, `onboardingComplete` | Same as H3. An absent profile is `null` and onboarding is `false`. A profile with unset fields is returned as stored. |
| `latestWeight` | The H3 weight object for the newest owned measurement by `measuredAt`, `createdAt`, then `id`, or `null` without a measurement. |
| `metrics` | The H4 metrics fields `currentWeightKg`, `bmi`, `bmrKcalPerDay`, `maintenanceKcalPerDay`, and `targetKcalPerDay`. Each unavailable value is `null`. |
| `goal` | The current `goalType`, `targetWeightKg`, `goalStartedAt`, `goalStartWeightKg`, `weightChangeKg`, `remainingWeightKg`, and `goalReached`, using H3 and H6 rules. This is `null` when both stored goal fields are unset. A partial goal keeps its unset fields and unavailable progress values as `null`. |
| `activePlan` | The owned active plan's U2 metadata, or `null` when no plan has active status. |
| `today` | One U3 calendar entry for today's Istanbul date. If no plan applies, the date is still present, `meals` is `[]`, and all other fields are `null`. Optional planned targets and nutrients retain their stored values, including `null` and zero. |
| `adherence` | `checkDate`, `todayStatus`, and `streakCount` from H6. Without an answer, `todayStatus` is `unanswered`; the streak can still include consecutive Yes answers through yesterday. `history` contains 21 consecutive Istanbul dates in ascending order, ending on `checkDate`. Each entry includes `date`, `planId`, `dayNumber`, and `followedPlan`, with the same effective-plan and null rules as U3. |

The dashboard reads from one database snapshot. Calendar selection, streak, and age-dependent metrics use the same Istanbul date. The response describes planned meals and nutrition values.

### U7 — Express hosting

Deployment and any applicable operational endpoint contracts are pending the hosting decision. [Decisions](DECISIONS.md)


### G18 · Plan previews

`POST /api/v1/ai/plan-proposals` requires authentication and an initialized app user. Send an
`application/json` object, up to 2 MiB plus 32 KiB of revision metadata. An empty object requests a new plan. Supported fields:

| Field | Meaning |
| --- | --- |
| `locale` | `tr` (default) or `en`. |
| `currentPreview`, `currentPlan`, or `planId` | Supply at most one. Send the previous preview response as `currentPreview` to carry its plan-only dietary preference forward. `currentPlan` accepts the plan alone. `planId` accepts the decimal string ID of an owned saved, active or archived plan. An unknown or foreign ID returns `404`. |
| `changeRequest` | Nonblank change instruction up to 1,000 Unicode code points. A targeted revision requires this field and a starting plan. |
| `dayNumbers` | Unique targeted whole days, using integers 1–21. |
| `mealTargets` | Up to 100 unique objects with `dayNumber` and one-based meal `position`. Whole-day targets and meal targets cannot overlap. |
| `dietaryPreference` | Proposal-wide `vegetarian` or `vegan` preference. Use this field for a dietary change or to carry the preference forward when sending `currentPlan`. A targeted revision cannot override a preference carried by `currentPreview`. The field does not modify the profile. |

For a targeted revision, the server copies the original title and unselected days or meals from
the starting plan. Meal-only revisions also preserve the day’s calorie and protein targets.
Existing links in unchanged text are preserved. New or changed model text cannot include links.
The complete result must still satisfy its effective dietary constraints.
A successful response is `200` with `{ "plan": { ... }, "sourceReferences": [] }` and a
`dietaryPreference` field when a plan-only preference applies. Source references are catalog-backed `{ title, url }`
objects, when available. The preview writes no plan records. An approved plan must still be
submitted to `POST /api/v1/plans`.

Errors include `422 PLAN_DIET_UNVERIFIED`, `502 AI_UPSTREAM_ERROR`, `503 AI_UNAVAILABLE`, and
`504 AI_TIMEOUT`. The server validates supported vegetarian or vegan rules and known food exclusions
against its fixed ingredient catalog, and rejects diets outside that catalog's verifiable scope.
Recorded food allergies fail closed because the catalog cannot verify cross-contact safety.

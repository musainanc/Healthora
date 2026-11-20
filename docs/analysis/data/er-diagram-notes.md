# Healthora - Revision 2 E-R Diagram Notes

The [E-R diagram](er-diagram.puml) describes the nine PostgreSQL application tables in the `public` schema. See the [backend data model](../../backend/DATA_MODEL.md), [Version 2.0 requirements](../../diagrams/requirement_specification_report.md), and [initial migration](../../../database/migrations/001_v2_nine_table_schema.sql).

## Keys and integrity

- An asterisk marks a `NOT NULL` column. `PK`, `FK`, and `UK` denote primary, foreign, and unique keys. Eight tables use generated `BIGINT` identity keys. The profile shares its user's primary key, so each user can have at most one profile.
- `app_users.firebase_uid` is required and unique. Firebase manages credentials and tokens.
- `nutrition_plans` uses `UNIQUE (user_id, client_request_id)` for idempotent saves and `UNIQUE (id, user_id)` as the target of the check-in ownership FK. A partial unique index permits at most one plan with status `active` per user.
- `plan_days` uses `UNIQUE (plan_id, day_number)` and restricts day numbers to 1 through 21. Deferred constraint triggers validate exactly 21 days per plan and at least one meal per day at transaction commit. Unsupplied meal nutrients stay `NULL`.
- `plan_check_ins` uses `UNIQUE (user_id, check_date)` for daily upserts. Its composite FK `(plan_id, user_id)` references `nutrition_plans(id, user_id)` with `ON DELETE RESTRICT`. The independent `user_id` FK references `app_users(id)`. The other ownership FKs cascade on deletion.
- `ai_messages` uses `UNIQUE (conversation_id, sequence_number)` and `UNIQUE (conversation_id, request_id, role)`. Sequences start at 1. A supplied request ID deduplicates retries for the same role within the conversation. Multiple messages may have a null request ID. Roles are `user` and `assistant`, and statuses are `pending`, `completed`, and `failed`.

## Row-level security

RLS is enabled on all nine tables. Supabase verifies Firebase tokens. The `read_own_rows` policy matches the verified Firebase subject to `app_users.firebase_uid`.

| Tables | Ownership path |
| --- | --- |
| `app_users` | Match the verified Firebase subject to `firebase_uid`. |
| `user_profiles`, `weight_measurements`, `nutrition_plans`, `plan_check_ins`, `ai_conversations` | Resolve `user_id` to a visible application user. |
| `plan_days` | Resolve `plan_id` to a visible nutrition plan. |
| `plan_meals` | Resolve `plan_day_id` to a visible plan day. |
| `ai_messages` | Resolve `conversation_id` to a visible AI conversation. |

The migration grants `SELECT` to `authenticated` and `SELECT`, `INSERT`, `UPDATE`, and `DELETE` to the trusted backend `service_role`. Application writes go through the backend, which determines the caller from the verified Firebase ID token.

## Profile, weight, and derived BMR

The active weight goal lives on `user_profiles`. Setting or changing it records `goal_started_at` and captures the latest measured weight in `goal_start_weight_kg` when available. Routine weight entries preserve those values. The latest weight is the first measurement ordered by `measured_at DESC, created_at DESC, id DESC` for the user. Historical and multiple same-day entries are supported. Weight must be positive, and the database rejects future measurement timestamps.

Calculate current Mifflin-St Jeor BMR on demand from the latest weight, current height, age derived from `birth_date`, and a supported `sex_for_calculation` value. This keeps the estimate current as those inputs change. Return an unavailable metric when required inputs are missing or invalid. Store the inputs and metrics actually used for plan generation in `nutrition_plans.generation_context` so the generation-time estimate remains reproducible.

## Plan lifecycle and 21-day calendar

- Save the approved proposal as `saved` with all days and meals in one transaction. Activation is a separate user action. When replacing an active plan, archive it and set its exclusive `active_until` before activating the replacement in the same transaction. Preserve published content and make content revisions as a new plan version. The application rejects a same-day switch when today's check-in already exists.
- Use local dates in `Europe/Istanbul`. An active or archived plan applies on or after both `start_date` and `active_from`, and before `active_until` when set. For an applicable date, compute the cycle day as `((calendar_date - start_date) % 21) + 1`. The 22nd calendar day reuses day 1.
- The API accepts an answer for today's applicable active plan. A check-in stores the applicable plan and computed cycle day. The database trigger validates that the plan is outside `saved` status, that the date falls in its effective window, and that the stored cycle day matches the formula. Yes is `true`, No is `false`, and a missing row represents an unanswered day.

## Read-time adherence streak

Derive the streak from `plan_check_ins` across plan boundaries. If today's answer is Yes, start counting at today. If today is unanswered, start at yesterday. If today's answer is No, return zero. Count consecutive `true` answers backward until the first No or missing date.

## Blood-test PDF retention

The PDF and its extracted text are request-scoped on both services and are discarded after processing. Persist only the educational interpretation and its non-diagnostic disclaimer as assistant text in `ai_messages.content` within the user's conversation. Store genuine source metadata in `source_references` when available.

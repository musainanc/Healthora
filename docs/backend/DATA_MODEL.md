# Healthora v2 Database and Data Model Specification

**CMPE 331 / Healthora**  
**Specification baseline:** 16 November 2026

Healthora v2 defines nine application tables in the `public` schema of PostgreSQL, hosted on Supabase. The model specification defines the application requirements, and the initial migration defines their SQL implementation. [Model specification](../../database/DATA_MODEL.TXT) · [Initial migration](../../database/migrations/001_v2_nine_table_schema.sql)

## Identity, ownership, and time

- Firebase Auth identifies users through `app_users.firebase_uid`. Healthora stores neither passwords nor authentication tokens in the application database.
- Eight tables use `BIGINT GENERATED ALWAYS AS IDENTITY` primary keys. `user_profiles.user_id` uses the existing application user ID as both its primary key and its foreign key. The API serializes all `BIGINT` identifiers and identifier references as JSON strings.
- The calendar day begins at midnight in `Europe/Istanbul`. `check_date`, `start_date`, `active_from`, and `active_until` are local calendar dates stored as `DATE`. Derive a local date from a timestamp with `(event_timestamp AT TIME ZONE 'Europe/Istanbul')::date`. `birth_date` is also a `DATE`. Event timestamps (`created_at`, `updated_at`, `measured_at`, and `goal_started_at`) use `TIMESTAMPTZ`.
- All user data resolves to `app_users.id` through direct or parent relationships. Foreign keys prevent orphaned records and enforce matching ownership for check-ins. Check constraints and triggers validate row and plan invariants.

### Row-level security

All nine tables enable row-level security (RLS). Hosted Supabase Third-Party Auth verifies Firebase tokens. `healthora_firebase_subject()` returns the nonempty text `sub` claim when `iss` equals `https://securetoken.google.com/` followed by the token's `aud` value. The `read_own_rows` policy grants `authenticated` users read access through these ownership paths:

| Tables | Ownership test |
| --- | --- |
| `app_users` | The Firebase subject matches `firebase_uid`. |
| `user_profiles`, `weight_measurements`, `nutrition_plans`, `plan_check_ins`, `ai_conversations` | `user_id` references a visible `app_users` row. |
| `plan_days` | `plan_id` references a visible `nutrition_plans` row. |
| `plan_meals` | `plan_day_id` references a visible `plan_days` row. |
| `ai_messages` | `conversation_id` references a visible `ai_conversations` row. |

The migration revokes table privileges from `PUBLIC`, `anon`, and `authenticated`, then grants `SELECT` to `authenticated` and `SELECT`, `INSERT`, `UPDATE`, and `DELETE` to the trusted backend role `service_role`.

## Application tables

In the column definitions, a dash indicates that there is no explicit default or additional column-level rule. PostgreSQL backs each `PRIMARY KEY` and `UNIQUE` constraint with a unique B-tree index. The sections below also list the indexes declared separately by the migration.

### 1. app_users

Maps application accounts to their required, unique Firebase UIDs.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `firebase_uid` | `TEXT` | No | `UNIQUE` |
| `display_name` | `TEXT` | Yes | — |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

Leave `display_name` as `NULL` when absent. The application does not derive a display name from an email address.

### 2. user_profiles

Stores physical profile data, dietary preferences, and the current weight goal. Each user may have at most one profile.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `user_id` | `BIGINT` | No | PK and FK → `app_users(id) ON DELETE CASCADE` |
| `birth_date` | `DATE` | Yes | — |
| `height_cm` | `NUMERIC(5,2)` | Yes | `CHECK (height_cm > 0)` |
| `sex_for_calculation` | `TEXT` | Yes | — |
| `activity_level` | `TEXT` | Yes | — |
| `goal_type` | `TEXT` | Yes | — |
| `target_weight_kg` | `NUMERIC(5,2)` | Yes | `CHECK (target_weight_kg > 0)` |
| `goal_started_at` | `TIMESTAMPTZ` | Yes | — |
| `goal_start_weight_kg` | `NUMERIC(5,2)` | Yes | `CHECK (goal_start_weight_kg > 0)` |
| `dietary_preferences` | `JSONB` | Yes | — |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

Treat an absent profile as incomplete onboarding and leave missing values unset. Derive age from `birth_date` and current weight from `weight_measurements`. `sex_for_calculation` supplies a supported input to the basal metabolic rate formula. Example `goal_type` values are `weight_loss`, `weight_gain`, and `maintenance`. Set `goal_started_at` when the goal changes. A routine weight entry does not reset it. The model permits `JSONB` or `TEXT[]` for `dietary_preferences`. The migration selects `JSONB`.

### 3. weight_measurements

Stores optional, timestamped weight measurements. A user may have multiple measurements.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `user_id` | `BIGINT` | No | FK → `app_users(id) ON DELETE CASCADE` |
| `weight_kg` | `NUMERIC(5,2)` | No | `CHECK (weight_kg > 0)` |
| `measured_at` | `TIMESTAMPTZ` | No | `CHECK (measured_at <= statement_timestamp())` |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

The application accepts historical measurements and multiple measurements on the same day. The schema imposes no daily entry requirement or day-based uniqueness constraint. `measured_at` records when the user weighed themselves and cannot be later than the SQL statement's start time. `created_at` records when the measurement was entered.

`idx_weight_measurements_latest` indexes `(user_id, measured_at DESC, created_at DESC, id DESC)`. For a given user, select the first row in that order to determine current weight.

### 4. nutrition_plans

Stores AI-proposed 21-day nutrition programs that the user approves and saves. A user may save multiple plans. `generation_context` records the profile and goal context used to generate the plan.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `user_id` | `BIGINT` | No | FK → `app_users(id) ON DELETE CASCADE` |
| `title` | `TEXT` | No | — |
| `version` | `INTEGER` | No | `1` |
| `status` | `TEXT` | No | `CHECK (status IN ('saved', 'active', 'archived'))` |
| `start_date` | `DATE` | Yes | — |
| `repeat_mode` | `TEXT` | No | `'cycle_21'` |
| `generation_context` | `JSONB` | Yes | — |
| `client_request_id` | `TEXT` | No | — |
| `active_from` | `DATE` | Yes | — |
| `active_until` | `DATE` | Yes | — |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |

- `UNIQUE (user_id, client_request_id)` prevents duplicate plans when the client retries a save request. `UNIQUE (id, user_id)` provides the reference key for check-in ownership.
- `idx_one_active_plan_per_user` is a partial unique index on `(user_id) WHERE status = 'active'`. A user may have at most one active plan.
- Save the plan as `saved` and insert all 21 days and their meals in one transaction. On activation, `start_date` defines the start of the cycle, and `active_from` defines the first applicable local day.
- `guard_published_plan` protects the identity, owner, version, cycle start, repeat mode, generation context, request ID, effective start, and creation timestamp of plans in `active` or `archived` status. Migration `002_allow_published_plan_rename.sql` (2026-11-28) removed the title from this list, so a user can rename any owned plan without changing its days, meals or check-ins. It prevents those plans from returning to `saved`. `guard_plan_days` and `guard_plan_meals` serialize child edits against activation and reject edits that affect a plan outside `saved` status. Save content revisions as a new plan version.
- When replacing an active plan, set its status to `archived` and set `active_until` to the first local date on which the old plan ceases to apply. Activate the replacement in the same transaction after archiving the current plan. This preserves the historical calendar and existing check-ins. The check-in foreign key restricts direct deletion of a referenced plan.

### 5. plan_days

Stores the 21 numbered cycle days and their daily nutrition targets.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `plan_id` | `BIGINT` | No | FK → `nutrition_plans(id) ON DELETE CASCADE` |
| `day_number` | `INTEGER` | No | `CHECK (day_number BETWEEN 1 AND 21)` |
| `calorie_target` | `NUMERIC(7,2)` | Yes | `CHECK (calorie_target >= 0)` |
| `protein_target_g` | `NUMERIC(6,2)` | Yes | `CHECK (protein_target_g >= 0)` |

`UNIQUE (plan_id, day_number)` ensures each cycle day occurs only once per plan. The `validate_new_plan`, `validate_plan_days`, and `validate_plan_meals` constraint triggers are `DEFERRABLE INITIALLY DEFERRED`. By default, they verify at transaction commit that each affected plan has exactly 21 days and that each day has at least one meal.

The cycle day is `((calendar_date - start_date) % 21) + 1`. The 22nd calendar day reuses cycle day 1. Store only days 1 through 21.

### 6. plan_meals

Stores the suggested meals for each plan day. Each day must have at least one planned meal.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `plan_day_id` | `BIGINT` | No | FK → `plan_days(id) ON DELETE CASCADE` |
| `meal_type` | `TEXT` | No | — |
| `sort_order` | `INTEGER` | No | `1` |
| `title` | `TEXT` | No | — |
| `description` | `TEXT` | Yes | — |
| `portion_description` | `TEXT` | Yes | — |
| `calories` | `NUMERIC(7,2)` | Yes | `CHECK (calories >= 0)` |
| `protein_g` | `NUMERIC(6,2)` | Yes | `CHECK (protein_g >= 0)` |
| `carbs_g` | `NUMERIC(6,2)` | Yes | `CHECK (carbs_g >= 0)` |
| `fat_g` | `NUMERIC(6,2)` | Yes | `CHECK (fat_g >= 0)` |

Example `meal_type` values are `breakfast`, `lunch`, `dinner`, and `snack`. Leave nutrient values at `NULL` when the AI service does not supply them. Do not substitute zero or fabricate values. `idx_plan_meals_day` indexes `(plan_day_id)`.

### 7. plan_check_ins

Records the user's yes-or-no answer about following the plan that applies on a given day.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `user_id` | `BIGINT` | No | FK → `app_users(id) ON DELETE CASCADE`, part of the composite FK |
| `plan_id` | `BIGINT` | No | Part of the composite FK |
| `check_date` | `DATE` | No | Local calendar date |
| `plan_day_number` | `INTEGER` | No | `CHECK (plan_day_number BETWEEN 1 AND 21)` |
| `followed_plan` | `BOOLEAN` | No | `true` for yes, `false` for no |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

- `UNIQUE (user_id, check_date)` permits at most one answer per user per local day. Use this key to upsert repeated answers. The absence of a row means the question is unanswered.
- `FOREIGN KEY (plan_id, user_id) REFERENCES nutrition_plans(id, user_id) ON DELETE RESTRICT` ties the check-in to a plan owned by the same user and protects historical check-ins from plan deletion. `idx_plan_check_ins_plan` indexes `(plan_id, user_id)`.
- The `validate_check_in_day` trigger runs before insert or update of `plan_id`, `user_id`, `check_date`, or `plan_day_number`. For a matching plan, it requires a plan outside `saved` status, a non-null `start_date`, a date on or after `GREATEST(start_date, active_from)`, a date before `active_until` when set, and a cycle day that matches the calculated value. The composite foreign key rejects missing or foreign-owned plans.
- Calculate adherence streaks from check-ins.

### 8. ai_conversations

Stores user-owned AI conversation sessions. A user may have multiple conversations.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `user_id` | `BIGINT` | No | FK → `app_users(id) ON DELETE CASCADE` |
| `title` | `TEXT` | Yes | — |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

`idx_ai_conversations_user` indexes `(user_id)`.

### 9. ai_messages

Stores ordered user and assistant messages. Each message inherits ownership from its parent conversation.

| Column | PostgreSQL type | Nullable | Default or constraint |
| --- | --- | --- | --- |
| `id` | `BIGINT` | No | `GENERATED ALWAYS AS IDENTITY`, PK |
| `conversation_id` | `BIGINT` | No | FK → `ai_conversations(id) ON DELETE CASCADE` |
| `sequence_number` | `INTEGER` | No | `CHECK (sequence_number >= 1)` |
| `role` | `TEXT` | No | `CHECK (role IN ('user', 'assistant'))` |
| `content` | `TEXT` | No | — |
| `status` | `TEXT` | No | `'completed'`, `CHECK (status IN ('pending', 'completed', 'failed'))` |
| `source_references` | `JSONB` | Yes | — |
| `request_id` | `TEXT` | Yes | — |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` |

- `UNIQUE (conversation_id, sequence_number)` ensures each sequence position is unique within a conversation.
- `UNIQUE (conversation_id, request_id, role)` prevents duplicate messages of the same role when a request with an ID is retried, including retries after failed AI responses. Multiple messages may have a `NULL` request ID.
- When available, `source_references` contains genuine source metadata. Store explanations of blood-test PDFs as text in the `content` field of an `assistant` message.

## Scope exclusions

| Excluded tables or data | Scope decision |
| --- | --- |
| `meal_entries` | Store planned meals only. Actual meal consumption is outside the model. |
| `daily_logs` | Daily totals for consumed or remaining calories and micronutrients are outside the model. |
| `weight_goals` | Store the current weight goal in `user_profiles`. Separate goal history is outside the model. |
| `calorie_targets` | Separate calorie target history is outside the model. Plan-day calorie targets belong in `plan_days`. |
| `progress_trackers` | Derive adherence streaks from `plan_check_ins` without storing a separate counter. |
| `biomarkers`, `biomarker_references`, `blood_tests`, `blood_test_results`, and `blood_test_uploads` | Process blood-test PDFs temporarily on the server and delete the files after processing. Retain only the assistant's text explanation in `ai_messages`. If the project later adopts permanent PDF storage on an external server, add a file-reference table through a separate migration. |
| Retrieval-augmented generation (RAG) and vector embedding tables | The AI team must approve any addition of these tables. |

If an existing Supabase environment contains legacy tables, inspect their contents and use a data-preserving migration plan before considering any `DROP` or reset.

## U1 migration

The backend migration runner developed by Ufkun for U1 must scan only `database/migrations/`. This directory is the authoritative schema source for fresh and local database installations and includes `001_v2_nine_table_schema.sql`. The `supabase/migrations/` directory records the migration history of the hosted Supabase project, including the v2 migration already applied to the live database. Do not run `001_v2_nine_table_schema.sql` against the live database.

The U1 runner executes `001_v2_nine_table_schema.sql` as a single migration in a Supabase environment where the nine target tables are absent. The migration uses Supabase's `auth.jwt()` function and the `anon`, `authenticated`, and `service_role` roles. The migration and `schema.sql` contain identical SQL. [U1 migration](../../database/migrations/001_v2_nine_table_schema.sql) · [Schema SQL](../../database/schema.sql)

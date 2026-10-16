# Healthora — E-R Diagram Constraints and Assumptions

These notes accompany the presentation version of `er-diagram.puml` and `er-diagram.png`. They are intentionally kept outside the diagram to improve readability.

## Keys and relationships

- `PK` denotes a primary key; `FK` denotes a foreign key. An asterisk marks a required (`NOT NULL`) field, which is a draft assumption.
- Every foreign key references the connected parent table's `id`. All seven foreign keys are required.
- `health_profiles.user_id` is both its primary key and a foreign key to `users.id`, allowing each user zero or one health profile.
- A user may have zero or many weight measurements, weight goals, progress trackers and diet plans. Each of those records belongs to exactly one user.
- Each saved diet plan contains exactly 21 day records. Each day belongs to exactly one plan.
- Assumption: each saved day contains at least one planned meal. Each meal belongs to exactly one day. Multiple meals of the same type are allowed; no relative ordering is required.

## Business constraints

- `progress_trackers.end_date >= progress_trackers.start_date`. The user freely enters the title and chooses both dates. No predefined tracker types, numeric targets, units, check-ins or progress entries are included.
- `weight_goals.goal_type` is one of `loss`, `maintenance` or `gain`. Multiple historical goals are retained; `user_id` is not unique in this table.
- `diet_plan_days.week_number` is between 1 and 3 inclusive.
- `diet_plan_days.day_of_week` is one of `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday` or `Sunday`.
- `(diet_plan_id, week_number, day_of_week)` must be unique. A complete plan contains all 21 distinct combinations. The range and uniqueness rules limit the maximum to 21; completeness must additionally be validated when saving the plan.
- Assumption: week 1 starts on the plan's `start_date`, and each week covers seven consecutive days. The last covered date is `start_date + 20 days`, inclusive. The start date need not be a Monday.
- Meals are independently specified for each day record, so Mondays in different weeks may differ.
- Plans are saved AI-generated plans. Generation occurs only on the user's explicit request. There is no automatic repetition or new generation after three weeks; older plans remain as history.
- Planned meals describe intended food, not actual food consumption.

## Draft choices

The data types use PostgreSQL conventions. Required-field choices, status vocabularies and the full vocabularies for gender, activity level and meal type remain design decisions. No database migrations or application implementation are included.

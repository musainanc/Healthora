# Backend Decisions

**CMPE 331 / Healthora · Task 00**

Confirmed rules define shared behavior for implementation. Suggested v1 defaults describe implementation choices that module owners can refine. The data model defines the corresponding persistence rules. [Data model](DATA_MODEL.md)

## Confirmed rules

### 21-day plan cycle

For a date within a plan's effective period, compute `dayNumber = (calendarDaysSinceStart % 21) + 1`. Calculate `calendarDaysSinceStart` as the difference between local calendar dates in `Europe/Istanbul`, with the start date at offset zero. Day 22 uses the original day 1. The cycle requires neither cloned rows nor a new AI generation request.

### Daily adherence check-in

The API accepts writes and updates only for today's `Europe/Istanbul` date and the authenticated user's plan applicable on that date. One row per user and date supports changing the answer by upsert. `true` means Yes, `false` means No, and a missing row means `unanswered`. Today-only behavior is an API rule. The data model also supports reading historical check-ins.

### Adherence streak

Derive the streak from `plan_check_ins` at read time. If today's answer is Yes, count consecutive Yes answers backward from today. If today is unanswered, start at yesterday. If today's answer is No, return zero. Stop at the first No or missing day in the backward scan. Count across plan boundaries because a plan change alone does not reset the streak.

### Plan activation

Activating a `saved` plan archives the current `active` plan, when one exists, and activates the replacement in the same transaction. Set the old plan's `active_until` to the first local date on which it ceases to apply. Reject a same-day switch with `409 Conflict` if the user already has a check-in for today, regardless of the answer. Preserve historical check-ins and create a new plan version for changes to published content.

## Suggested v1 defaults

- Resolve the local date once per write operation so each request uses a consistent date if it crosses midnight.
- Serialize activation and check-in writes for the same user, then evaluate both rules inside their respective transactions. This prevents concurrent requests from bypassing the same-day switch rule.

## Open module dependencies

| Module | Pending decision |
| --- | --- |
| H4 | Confirm the BMR formula, supported inputs and missing-input behavior, and activity levels and their multipliers. |
| U5 | Obtain AI team agreement on PDF size and page limits and other upstream contract details. |
| U7 | Select the hosting target for the Express service and confirm its deployment requirements. |

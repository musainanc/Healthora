# Backend Scope

**CMPE 331 / Healthora · Task 00**

The Revision 2 scope is defined by the data model and its source specification. The branch inventory below records implementation status independently of the scope. [Data model](DATA_MODEL.md) · [Source specification](../../database/DATA_MODEL.txt)

## Branch inventory

Reviewed tracked files on `feat/data-backend` at `be763ee`.

| Area | Present | Missing from the branch |
| --- | --- | --- |
| Frontend entry points | `index.html`, `src/main.jsx`, `src/App.jsx`, and `vite.config.js`. The React app observes Firebase auth state and uses it to select the signed-out or dashboard view. | A shared frontend API client and Firebase ID-token forwarding to `/api/v1`. |
| Firebase and auth UI | `src/services/firebase.js`, `src/components/auth/Login.jsx`, `src/components/auth/Register.jsx`, and `src/components/auth/auth.css`. The Firebase client exposes email registration, login, logout, and password reset. | An Express API entry point and server-side Firebase ID-token verification middleware. |
| Dashboard | `src/components/Dashboard.jsx`, `DailySummary.jsx`, `HealthMetrics.jsx`, and `WeightGoal.jsx` under `src/components/`, with fixtures in `src/services/dashboardData.js` and goal helpers in `src/services/dashboardGoals.js`. | Backend-backed dashboard data and dedicated frontend flows for plan proposals, daily check-ins, assistant chat, and PDF explanations. |

The dashboard defaults to mock data. Frontend fixtures and calculation helpers do not establish backend requirements.

## Revision 2 application tables

| Table | Responsibility |
| --- | --- |
| `app_users` | Application accounts and Firebase UID mapping. |
| `user_profiles` | Physical profile, dietary preferences, and current weight goal. |
| `weight_measurements` | Optional timestamped measurements used to derive current weight and weight trends. |
| `nutrition_plans` | User-approved 21-day plans and their saved, active, or archived state. |
| `plan_days` | The 21 cycle days and their planned nutrition targets. |
| `plan_meals` | Suggested meals and any supplied nutrition values. |
| `plan_check_ins` | One daily adherence answer per user, tied to a plan owned by that user. |
| `ai_conversations` | User-owned assistant conversations. |
| `ai_messages` | Ordered user and assistant messages, including replies to messages sent with a blood-test PDF. A reply may interpret the report and quote its values. The PDF, its rows and the parsed results are not stored. |

## Excluded features

- Actual meal logging or consumption tracking, including `meal_entries`.
- Daily consumed or remaining calories, macros, or micronutrient totals, including `daily_logs`. Planned nutrition values remain in scope.
- Separate weight-goal and calorie-goal history, including `weight_goals` and `calorie_targets`.
- Structured blood tests, biomarker entry or reference-range categorization, and persistent PDF uploads (exception: G27 lets the assistant interpret a transient attached PDF against the lab's own printed ranges, or widely accepted adult values for tests printed without one, in a chat reply; see [Decisions](DECISIONS.md#g27--lab-results-in-chat-owner-decision-2026-11-24)), including `biomarkers`, `biomarker_references`, `blood_tests`, `blood_test_results`, and `blood_test_uploads`.
- Consumption-based or weight-entry-based streaks and persisted counters such as `progress_trackers`. Adherence streaks are derived from plan check-ins.
- Application-owned RAG or vector embedding tables without an explicit AI team decision.

## Legacy artifacts requiring alignment

| Artifacts | Later alignment |
| --- | --- |
| `docs/requirement_specification_report.md`, its PDF export, `docs/analysis/requirement_analysis_report.md`, and `docs/user_stories.md` | Revise superseded consumption, streak, goal-history, and biomarker requirements and acceptance scenarios. |
| `docs/analysis/data/er-diagram.puml`, `docs/analysis/data/er-diagram-notes.md`, and their rendered artifacts | Update the legacy ER representation to the nine-table model. |
| `docs/test_specifications.md` and `tests/functional.test.js` | Replace superseded assertions such as FT-05 consumption/log-based streaks, FT-06 meal and calorie logging, and FT-08 biomarker classification. Recheck FT-09 against the transient PDF flow. |
| `tests/validate_requirements.py` | Update requirement and test traceability checks once the revised artifacts agree. |

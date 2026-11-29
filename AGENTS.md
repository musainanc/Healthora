# Healthora repository instructions

Read and follow [.AGENTS/AGENTS.md](.AGENTS/AGENTS.md) for the contribution guide. Apply the following workflow to Healthora roadmap work.

## Live GitHub workflow

During authorized roadmap delivery, publish verified Kanban status changes to `origin/main` as separate commits containing only `docs/diagrams/KANBAN.md`. Publish **In Progress** after verifying ownership and the task branch, then publish the PR link and current status after opening or resuming the PR. Publish verified acceptance and newly ready cards during authorized reconciliation. Follow the [Kanban publishing procedure](docs/diagrams/GITHUB_TASK_WORKFLOW.md#publish-kanban-updates-to-main) for isolation, concurrent updates, and branch protection. Keep status-only requests read-only.

Read [GITHUB_TASK_WORKFLOW.md](docs/diagrams/GITHUB_TASK_WORKFLOW.md) for readiness reports, PR queues and issue delivery. Every such request requires live issue and PR queries against the GitHub repository identified by `origin`. Use authenticated GitHub CLI when the connector fails or gives incomplete results, even if `gh` is absent from the current PATH. Follow the CLI discovery and network approval steps in the workflow. A Kanban-only answer does not satisfy the request. If live queries still fail, report the specific blocker and mark any local candidates unverified. Status reports remain read-only.

An explicit instruction to start or implement a roadmap task authorizes the standard task delivery flow in that guide, including fetching `origin/main`, creating and switching to a task branch, committing scoped changes, pushing the branch and opening its PR against `main`. It also authorizes recording ownership on the existing issue by assigning the authenticated worker or, if assignment is unavailable, posting one claim comment as described in the workflow. Verify the visible claim before publishing **In Progress**. Requests to list, plan or review work are read-only. Merging or closing PRs or issues directly, changing repository settings, and production operations require separate authorization. Follow the guide for concurrent and resumed work.

## Select a task

1. Read [KANBAN.md](docs/diagrams/KANBAN.md) and inspect the current Git status and relevant files. Check linked issues, PRs and team claims when available. For sprint, priority and issue-to-task mappings, use [SCRUM_BACKLOG.md](docs/diagrams/SCRUM_BACKLOG.md).
2. If the user names a G/T task, select that task. If the request describes an outcome, match it to a single task by its full acceptance criteria. For a generic request such as "sıradaki görevi yap", select one unclaimed Ready card in the requested sprint or work area, using confirmed sprint priority first and the source order as the tie-breaker. With no confirmed sprint or priority, use source order. Follow the user's scope for requests outside the roadmap. A status or review request is read-only.
3. Determine availability only from verified task prerequisites, active ownership, review status and completion status. List every open card whose prerequisites are complete and that is unclaimed, outside review and unfinished. Record permissions, external settings, tooling and environment limitations as delivery notes. They never remove a card from Ready. When starting work, proceed with authorized steps and document any remaining action that requires access. For a generic pull, skip cards with unmet prerequisites, active claims, work in review or accepted completion.
4. Find the selected ID in [görev listesi testli.md](g%C3%B6rev%20listesi%20testli.md). Read its full section, including its own prompt if present, original actions and all acceptance criteria. Before editing, state the issue number, selected ID, branch and why the work is eligible. Follow the live claim rules and coordinate shared files before concurrent work.

## Common prompt for every roadmap task

In each AI-assisted PR, record the AI contribution, what a human reviewed or changed, and the verification evidence. Use `Refs #76` when the PR supplies review checklist evidence. In the next suitable behavior PR, capture a test failing for the expected reason before the implementation and the same test passing afterward. Link both results in the PR. Apply the release versioning rule in the [contribution guide](.AGENTS/CONTRIBUTING.md).

You are working on exactly one task in the existing Healthora repository. Before changing anything, inspect the actual files and the authoritative SCOPE.md, DECISIONS.md, DATA_MODEL.md, API_CONTRACT.md, AI_CONTRACT.md. Preserve all working code and the nine-table schema. Do not treat outdated ZIP-internal reports, ER diagrams, old README or old functional specifications as new requirements. Implement the complete task, including every original “Yapılacaklar” item and the additional test/CI acceptance items. Add or update unit tests for business logic, SQL integration tests for persistence and ownership, and Playwright tests when the UI changes. Use isolated test data and mock paid AI calls in routine CI; do not access production Firebase/Supabase or real PDF health data. Run all relevant commands, report actual results; never disable tests, bypass rules or claim an unrun test passed. Do not edit shared src/App.jsx, backend/src/app.js, migration files or global package configuration unnecessarily. At the end report changed files, behavior, tests, executed commands, failures, PR readiness and any remaining dependencies. If a required third-party setting needs human access, document the exact UI steps rather than pretending it was enabled.

Work on the selected task in the existing repository. Inspect the actual implementation and the five authoritative contracts under `docs/backend/` (`SCOPE.md`, `DECISIONS.md`, `DATA_MODEL.md`, `API_CONTRACT.md`, `AI_CONTRACT.md`). Preserve working code and the nine-table schema. Treat the full selected task section, its acceptance criteria and this block as the implementation brief. Surface conflicts with the contracts.

Implement the applicable original actions and test/CI acceptance criteria within the task scope. Add or update unit tests for business logic, isolated SQL tests for persistence and ownership, and browser coverage for relevant UI flows as required by the task and existing test setup. Use synthetic fixtures and deterministic AI stubs in routine CI. Keep real health records, credentials and production Firebase/Supabase out of test runs. Preserve shared files unless the task requires a coordinated edit. Run relevant checks and report the real results. Keep failing or unavailable checks visible and document external settings that still require access.

At handoff, record the task ID, changed behavior and files, commands and results, review readiness, and pending dependencies. Link the existing issue and PR. Update [KANBAN.md](docs/diagrams/KANBAN.md) during authorized roadmap delivery and acceptance work as described in the [GitHub task workflow](docs/diagrams/GITHUB_TASK_WORKFLOW.md#start-and-deliver-one-task). Use GitHub for live status and keep the local Kanban as the dependency reference.



# Healthora — Coding Agent Contribution Guide

This document sets repository-specific guidance for coding assistants contributing to **Healthora**, the CMPE 331 health and nutrition web application. It does not grant permission to change GitHub state or override human decisions. Follow the user's specific task and higher-priority instructions. Report contradictions with `docs/backend/` rather than silently ignoring them.

## 1. Product scope and safety

Healthora supports authenticated user profiles, BMI/BMR and calorie estimates, weight goals, a **persistent, user-approved 21-day meal plan** with daily check-in tracking (`Done` / `Not Done`), an AI wellness assistant, and transient blood-test PDF summarization.

- Healthora is an educational wellness tool, **not a medical diagnostic or treatment service**. Do not invent lab reference ranges, prescribe medication, or present AI output as verified clinical advice. By owner decision ([G27 interpretation revision](docs/backend/DECISIONS.md#g27-interpretation-revision-owner-decision-2026-11-28)), the chat assistant interprets an attached lab report: it may name the condition a result pattern commonly points to, without presenting it as a confirmed diagnosis, and uses widely accepted adult values only for tests printed without a range.
- Use only **synthetic** health records, blood-test PDFs, and user profiles in tests, documentation, screenshots, and prompts. Never commit actual health records, passwords, Firebase private keys, Supabase credentials, API tokens, `.env` files, or `*.crt` SSL certificate files.
- Treat all profile, progress, meal, and blood-test data as sensitive. Enforce ownership and authorization on the backend (`app_users.id`), never relying on React checks alone.
- **Transient PDF Policy:** Blood-test PDFs are **never stored** on disk, database, or cloud object storage. Validate MIME type (`application/pdf`), magic bytes (`%PDF-`), and size (max 5 MB) in memory, treat extracted text as untrusted input, summarize via the server-side AI gateway into `ai_messages`, and discard the file buffer immediately after the request completes.
- AI-generated 21-day meal plans must be schema-validated (`docs/backend/AI_CONTRACT.md`) and checked against allergies and stated dietary restrictions. The user must explicitly approve a plan before activation (`status = 'active'`). Revisions create a new plan version and archive the previous plan without rewriting historical `plan_check_ins`.

## 2. Current implementation versus remaining milestones

**Completed & Verified Milestones (as of 2026-11-18):**

- **Frontend (Root):** React 19 + Vite 8 (ESM), Firebase Authentication client (`src/components/auth/`, `src/services/firebase.js`), dashboard components, and goal helpers (`src/services/dashboardGoals.js`). `src/services/dashboardData.js` still holds mock data until wired to `/api/v1/`.
- **Task 00 (Backend Docs):** Authoritative contracts finalized under `docs/backend/` (`SCOPE.md`, `DATA_MODEL.md`, `API_CONTRACT.md`, `AI_CONTRACT.md`, `DECISIONS.md`).
- **Task H1 (Database Schema):** Revision-2 9-table PostgreSQL schema deployed on hosted Supabase with strict `CHECK`/`UNIQUE`/cross-ownership constraints and RLS enabled (blocking direct browser Data API access).
- **Task U1 (Backend Skeleton):** Implemented under `backend/` (ESM, Express, `pg` connection pool with `verify-full` SSL support, vendor-agnostic migration runner at `backend/src/db/migrate.js` reading `database/migrations/`, graceful shutdown, and verified `200 OK` on `/api/v1/health` and `/api/v1/ready`).

**Remaining Milestones:**

- **Task H2:** Firebase Admin SDK token verification middleware and `POST /api/v1/auth/bootstrap` (`app_users` resolution).
- **Task U2:** Profile & weight tracking endpoints (`/api/v1/profile`, `/api/v1/weights`).
- **Task H3:** 21-day nutrition plan generation/approval/revision, deterministic `% 21` day mapping in `Europe/Istanbul`, and daily check-in endpoints.
- **Task U3:** Server-side Gemini AI gateway, chat persistence, and transient in-memory PDF blood-test summarization.
- **Task U4 & Frontend Wiring:** Replace mock data in `src/services/dashboardData.js` with live `/api/v1/` calls, add GitHub Actions CI, and complete security/acceptance verification.

## 3. Architecture & technical rules

| Layer | Choice | Rule |
|---|---|---|
| Frontend | React 19 + Vite 8 (root) | Local `http://localhost:5173` (or optional static deploy); never expose server credentials. |
| API | Node.js + Express (`backend/`) | Use ESM and `/api/v1/` route prefix per `docs/backend/API_CONTRACT.md`. |
| Identity | Firebase Authentication | Backend verifies Firebase ID tokens via Firebase Admin SDK on all protected routes. |
| Data | PostgreSQL (hosted Supabase) | Backend connects via `pg` pool (`verify-full` TLS) and enforces `user_id` ownership in every query. |
| Migrations | `database/migrations/` | Vendor-agnostic SQL migrations; keep `supabase/migrations/` separate for hosted history. |
| AI & PDF | Server-side LLM gateway | In-memory PDF processing only; strict JSON schema validation; prompt-injection defense. |

Do not add Supabase Auth or Supabase client SDK queries in the frontend. Prefer explicit units in identifiers (`weightKg`, `heightCm`, `targetCaloriesKcal`).

## 4. Scope, authority, and safe operations

- **Analysis, review, and audit requests are read-only by default.** Follow `AUDIT.md`. Do not alter files, dependencies, branches, or remote state during an audit.
- For implementation tasks, inspect relevant files and `git status` first. Change only task-scoped files.
- Obtain explicit human authorization before committing, pushing, opening/merging PRs, modifying production data, or running migrations against shared Supabase environments.
- Do not silently fetch/pull, reset, force-push, delete branches, or overwrite teammates' work.

## 5. Sources of truth

| Purpose | File |
|---|---|
| Backend Scope & Boundaries | `docs/backend/SCOPE.md` |
| 9-Table Data Model & Rules | `docs/backend/DATA_MODEL.md` |
| REST Endpoints & Error Envelope | `docs/backend/API_CONTRACT.md` |
| AI Prompts, Schemas & PDF Rules | `docs/backend/AI_CONTRACT.md` |
| Architecture & Timezone Decisions | `docs/backend/DECISIONS.md` |
| Vendor-Agnostic SQL Schema | `database/migrations/001_v2_nine_table_schema.sql` |
| Product Charter & Course Docs | `docs/CHARTER.md`, `docs/requirement_specification_report.md`, `docs/test_specifications.md` |
| Governance & Audit | `CONTRIBUTING.md`, `SECURITY.md`, `AUDIT.md` |

## 6. Team ownership

- **Musa İnanç:** Project manager, AI/frontend integration, architecture, and progress tracking.
- **Saltuğ Şamcı:** Frontend, requirements, BMI/BMR, and calorie calculations.
- **Hasan Gündüz:** Backend/database lead (H1 schema, H2 Firebase Auth & bootstrap, H3 21-day plans & check-ins).
- **Taha Ufkun Özer:** Backend/AI lead (U1 Express/DB runner, U2 profile/weights, U3 AI gateway & transient PDF summary, U4 CI/verification).
- **İlayda Şen:** Calendar, nutrition UI, functional/unit tests, and performance.
- **Ege Timor:** Authentication/frontend, security, SonarQube, and penetration testing.

## 7. Language and handoff

Use **Turkish for conversational explanations** to the team and **English for project code, comments, GitHub Issues/PRs, reports, and technical artifacts**, unless explicitly requested otherwise.

At handoff, state what changed, files affected, commands and exact outputs, known limitations, security impact, and pending approvals or `.env` keys needed.

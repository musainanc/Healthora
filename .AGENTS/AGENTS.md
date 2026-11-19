# Healthora — Coding Agent Contribution Guide

This document sets repository-specific guidance for coding assistants contributing to **Healthora**, the CMPE 331 health and nutrition web application. It does not grant permission to change GitHub state or override human decisions. Follow the user's specific task and higher-priority instructions. Report contradictions with `docs/backend/` rather than silently ignoring them.

## 1. Product scope and safety

Healthora supports authenticated user profiles, BMI/BMR and calorie estimates, weight goals, a **persistent, user-approved 21-day meal plan** with daily check-in tracking (`Done` / `Not Done`), an AI wellness assistant, and transient blood-test PDF summarization.

- Healthora is an educational wellness tool, **not a medical diagnostic or treatment service**. Do not invent lab reference ranges, diagnose conditions, prescribe medication, or present AI output as verified clinical advice.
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
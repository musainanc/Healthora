# Healthora — Read-only Engineering and Course-Readiness Audit

**Purpose:** A reusable read-only audit checklist for Healthora (CMPE 331). This file is **not** an audit result and does not claim any finding is resolved.

## 1. Read-only boundaries

For an audit request, inspect files and authorized read-only GitHub/service state only. Do not edit files, install dependencies, run migrations, deploy, fetch/pull, commit, push, merge, delete branches, or change remote settings. If a live check cannot be performed, report `UNVERIFIED`, not `PASS` or `FAIL`. Do not access or reveal secrets (`.env`, `*.crt`, Firebase keys) or real health data.

## 2. Evidence standard

For each item record: `ID`, `status`, `evidence`, `verification type`, `owner`, `next action`.

- **Statuses:** `SATISFIED`, `PARTIAL`, `NOT SATISFIED`, `UNVERIFIED`, `REGRESSION`.
- **Verification types:** `STATIC` (files), `HISTORICAL` (previous report), `LIVE` (current authorized remote state), `EXECUTED` (fresh test output), `NOT VERIFIED`.

A configuration file or diagram alone does not prove behavior. Never report planned acceptance tests in `tests/functional.test.js` as executed without a real harness and test output.

## 3. Healthora audit checks

| ID | Area | Required evidence |
|---|---|---|
| H01 | Frontend and identity | React build (`npm run build`), Firebase client sign-in/out, and replacement of `src/services/dashboardData.js` mock screens with `/api/v1/` calls. |
| H02 | Backend authorization | Express endpoints under `backend/` verify Firebase ID tokens via Firebase Admin SDK; `/api/v1/auth/bootstrap` resolves `app_users`; cross-user read/write is rejected in tests. |
| H03 | Database persistence | `database/migrations/001_v2_nine_table_schema.sql` applied via `backend/src/db/migrate.js`; RLS enabled on Supabase; real create/read/update persistence for `user_profiles` and `weight_measurements`. |
| H04 | 21-day nutrition plan | AI generation/schema validation (`AI_CONTRACT.md`), explicit user approval before activation, deterministic `% 21` repeat, versioned revisions, and preserved history. |
| H05 | Calendar and check-ins | `Europe/Istanbul` date-to-plan-day mapping, daily `Done` / `Not Done` check-ins (`plan_check_ins`), and adherence/streak calculations. |
| H06 | AI safety | Server-only Gemini API key, structured JSON output validation, allergy/dietary restriction enforcement, prompt-injection resistance, and non-diagnostic disclaimers. |
| H07 | Transient blood-test PDF | In-memory MIME/magic-byte/size validation, zero persistent file storage, untrusted-text sanitization, and summary persistence in `ai_messages`. |
| H08 | CI and tests | Real lint/build/unit/integration results across root frontend and `backend/`, test coverage, and active GitHub Actions CI run links. |
| H09 | Security and quality | Secrets/cert exclusion (`.env`, `*.crt`), parameterized SQL, input validation, SonarQube findings, and unresolved high-risk issues. |
| H10 | Environment & readiness | Verified local/hosted environment configuration, database TLS (`verify-full`), `/api/v1/health` & `/api/v1/ready` smoke checks, and backup/rollback steps. |
| H11 | GitHub collaboration | Issues, owners, PR reviews (`feat/data-backend` -> `main`), branch protections, CI gates, and team contributions. |
| H12 | Course deliverables | `docs/backend/*`, requirements/design/testing reports, test evidence, and final codebase checked against the CMPE 331 syllabus. |

## 4. Suggested audit output

1. Audit date, inspected branch/commit, and access limitations.
2. Executive summary and top risks.
3. H01–H12 status table with file paths, command outputs, and verification classes.
4. Planned versus implemented features (`00`, `H1`, `U1` vs `H2`–`U4`) and blockers.
5. Security/privacy and AI safety findings.
6. Course deliverables matrix against the CMPE 331 syllabus.
7. Up to five prioritized next actions with owners.
8. Scoped readiness decision: `READY`, `NOT READY`, or `INSUFFICIENT EVIDENCE`.

## 5. Reusable prompt

> Perform a **read-only Healthora engineering and CMPE 331 readiness audit**. Follow `AUDIT.md` and `AGENTS.md`. Read `docs/backend/*`, `docs/CHARTER.md`, `docs/test_specifications.md`, CI configuration, root frontend files, and `backend/` source files. Evaluate H01–H12 with verifiable file/line, commit, or test output evidence. Distinguish mocks, completed infrastructure (`00`, `H1`, `U1`), planned features (`H2`–`U4`), and inaccessible systems. Do not modify files, dependencies, Git state, or remote services. Report the scoped readiness decision and the five highest-priority next actions in the conversation only.
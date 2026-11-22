# Contributing to Healthora

Healthora is a CMPE 331 team project. Follow the contracts in `docs/backend/`, product scope in `docs/CHARTER.md`, and agent guidance in `AGENTS.md`.

## GitHub Flow

1. Start from an assigned GitHub Issue or milestone task (`H1`–`H3`, `U1`–`U4`) with clear acceptance criteria.
2. Work on a short-lived branch based on the latest verified `main` (e.g., `feat/data-backend`, `feat/<issue>-<slug>`, `fix/<issue>-<slug>`). Preserve existing branches and teammates' work.
3. Keep the React/Vite frontend in the repository root, the Node/Express API in `backend/`, and vendor-agnostic SQL migrations in `database/migrations/`.
4. Open a PR linked to the Issue. Include what changed, test commands/outputs, sanitized API examples, migration notes, and known limitations.
5. Request an independent human review before merging into `main`.

## Code and tests

- **Frontend (root):** Run `npm ci`, `npm run lint`, `npm run build`, and `node --test tests/ci/*.test.mjs`.
- **Backend (`backend/`):** Maintain `backend/package-lock.json` along with `lint` and `test` scripts (`npm test` inside `backend/`).
- **Database migrations:** Add sequential SQL files to `database/migrations/` and verify with `npm run migrate` (use `--baseline` only on pre-provisioned databases). Keep `supabase/migrations/` separate for hosted Supabase history.
- Write negative tests for every feature: invalid input, missing/expired Firebase token, cross-user resource access, rejected AI JSON output, invalid/oversized PDF uploads, and versioned plan revisions.
- Never commit `.env`, `*.crt`, Firebase private keys, or real user health records. Use synthetic fixtures only.

## Documentation and delivery

Use `vMAJOR.MINOR.PATCH` for release tags. Raise MAJOR for incompatible changes, MINOR for backward-compatible features, and PATCH for fixes. Tag only the approved release commit. Record the tag, commit SHA and short release notes together. Routine PRs do not need a version bump.

Keep `docs/backend/*` (`API_CONTRACT.md`, `DATA_MODEL.md`, `AI_CONTRACT.md`, `DECISIONS.md`) synchronized whenever endpoints, schemas, or business rules evolve. Coordinate shared Supabase migrations and environment keys with the backend leads before execution.

# Healthora release quality gate

Tracking: [T10 / #65](https://github.com/musainanc/Healthora/issues/65), [project review / #76](https://github.com/musainanc/Healthora/issues/76), and the [roadmap](../diagrams/KANBAN.md).

**Status: blocked for production.** The evidence snapshot below is for `d7516ad3d8768830d6e1cc1b01db97f877162354` from 2026-11-26. No production candidate or deployment is approved. Record the exact 40-character SHA, checks, reviewer, and deployment approval together in #65 before starting G34. Recollect evidence when the candidate changes.

## Required evidence

Open the Actions runs for the candidate and verify their full commit SHA and successful job conclusions. Run the same checks for changes proposed in PRs, then use the exact post-merge commit's `main` runs for the release decision. A green parent workflow is insufficient if a required job was skipped. Failed, canceled, stale, skipped, missing, or still-running required checks block approval. Investigate flaky checks before accepting a rerun and retain links to earlier failures.

| Workflow and exact check names | Snapshot at `d7516ad` |
| --- | --- |
| Healthora CI — `frontend-checks` (lint, tests and build), `backend-checks`, `e2e` (Playwright) | [Passed](https://github.com/musainanc/Healthora/actions/runs/45783168073) |
| Backend SQL integration — `backend-integration` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45783167980) |
| Dashboard browser checks — `dashboard-browser` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45783168007) |
| SonarQube — `coverage`, `sonarqube` | Coverage job passed. [Quality Gate failed](https://github.com/musainanc/Healthora/actions/runs/45783168021). Record the failed conditions, fix them, and confirm a passing candidate analysis in [SonarCloud](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main). |
| Security checks — `dependency-audit (.)`, `dependency-audit (backend)`, `api-security`, `secrets` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45783168091). The staging job was skipped on this event. |
| Lighthouse CI — `public-baseline` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45783168080). Review the recorded scores against the [T08 baseline](LIGHTHOUSE_BASELINE.md). |
| Backend performance baseline — `staging-baseline` | Candidate evidence pending. Run [T07](PERFORMANCE_BASELINE.md) after verifying the full SHA in the Railway staging deployment and refreshing its synthetic fixture. Record the run and threshold results. |
| Security checks — `staging-passive-baseline` | Candidate evidence pending. Use the [T09 staging procedure](SECURITY_REPORT.md#passive-staging-scan), verify the deployed SHA before and after the scan, and link the run and finding disposition. |

Assess security, data ownership, and database transaction findings before approval. Any unresolved critical or high-risk finding, cross-account access, or transaction violation blocks release. Record remaining lower-risk findings with an owner, tracking link, and reviewer disposition. Include the T09 human assessment record when the team supplies it. Keep staging runs on synthetic identities and data.

## GitHub enforcement

The project owner accepted manual CI review for T03. The private repository's current plan does not expose Rulesets for `main` (GitHub returned HTTP 403 and reported `protected: false`). The table lists observed Actions job names. The release reviewer checks them individually and records approval against the full candidate SHA in #65. [T03 decision](https://github.com/musainanc/Healthora/issues/27#issuecomment-7077207545) · [Archived setup guide](https://github.com/musainanc/Healthora/pull/81)

- On pushes to `main`, the automatic jobs above run unless GitHub skips the push by policy or commit directive. Use a candidate with actual runs.
- Most general workflows run on PR opening and when marked ready. They do not all run on later commits. Use the [CI review procedure](TEST_PLAN.md#automated-checks-and-ci-triggers) to produce fresh runs after the last review change. The fast security workflow also runs on PR updates.
- Fork and Dependabot PRs have no trusted Sonar credentials. Their coverage run does not substitute for the Sonar gate. A maintainer reviews the changes and verifies Sonar from a reviewed repository branch or the post-merge `main` SHA. Keep secrets out of untrusted jobs.
- If the organization later enables Rulesets, an administrator opens **Settings → Rules → Rulesets**, selects or creates a ruleset targeting `main`, and enables **Require status checks to pass** with the observed automated job names and their verified integration. Verify the rule on a test PR and check that the required names resolve before relying on it. Keep manual staging and release approvals tied to the candidate SHA.

## Railway approval and deployment

1. Before enabling a production source, the Railway owner opens **production → service → Settings → GitHub integration** and disables automatic deployments for each production service. Record the setting and reconcile any queued deployment. Keep production deployment access restricted to the designated operator. Railway's **Wait for CI** checks workflow conclusions and can allow skipped checks, so the operator must verify the full evidence table. [Railway autodeploy controls](https://docs.railway.com/deployments/github-autodeploys)
2. Record the approved full SHA, reviewer, approval timestamp, run links, environment, service, and intended operator in #65. Capture the staged revision and artifact or source identity. The operator deploys only the approved content. For a source-based deploy, use a clean isolated checkout of the approved SHA, verify `git rev-parse HEAD` and clean status, and submit that checkout with the Railway CLI linked to the intended project, production environment, and service. Use the reviewed service root and build configuration. Record the deployment ID and SHA together. [Railway CLI deploy reference](https://docs.railway.com/cli/up)
3. Record the production frontend and backend deployment links (or combined service link), deployed SHA, and smoke evidence. If the recorded source differs from the approved SHA, treat it as a failed deployment and follow rollback.

Production configuration, permissions, and deployment identity still require operator confirmation. G34 performs deployment only after T10 approval.

## Database and configuration before deploy

- Review `database/migrations/` and the migrations ledger for the candidate. Document expected changes, lock and downtime impact, and old-version compatibility. Test on isolated staging with the existing migration runner and verify ownership, rollback, and readiness against [the data model](../backend/DATA_MODEL.md#u1-migration). Record explicitly if the release has no migration.
- The database owner confirms the production restore point in **Supabase → Database → Backups**, confirms a restore rehearsal on an isolated instance, and records its timestamp, recovery point, and recovery time in the restricted release record. If managed backups are unavailable, agree on a verified encrypted logical backup and rehearse restore before approval. [Supabase backups](https://supabase.com/docs/guides/platform/backups)
- Verify separate Firebase projects, databases, AI keys and Railway environment variables for staging and production. Confirm production API origin, CORS, database TLS and Firebase configuration without copying values to GitHub or logs. Reserve synthetic smoke identities and avoid recording health data, credentials, or raw tokens.

## Smoke checks and rollback

- Observe HTTP 200 from `GET /api/v1/health` and `GET /api/v1/ready` and record timestamp and outcome. In the production UI, verify login with a designated synthetic account, dashboard loading, the owned cyclic plan calendar and today's check-in. Verify saved state after reload or re-login, then record redacted results and clean up the smoke fixture through the approved procedure. Link UI, liveness and readiness results to the exact deployment and SHA in #65. [API contract](../backend/API_CONTRACT.md#u1--operational-endpoints-and-migration-runner)
- If a critical smoke check fails, the operator pauses rollout, records failing evidence, and restores the previous known-good Railway deployment for each affected service after confirming schema compatibility. Recheck liveness, readiness and the UI on the restored deployment. For incompatible database changes, the database owner chooses approved forward repair or a rehearsed restore, with expected data loss and reconciliation accounted for. Do not automatically reverse a migration or restore over newer writes. [Railway rollback](https://docs.railway.com/deployments/deployment-actions)

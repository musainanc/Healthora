# Healthora release quality gate

Tracking: [T10 / #65](https://github.com/musainanc/Healthora/issues/65), [project review / #76](https://github.com/musainanc/Healthora/issues/76), and the [roadmap](../diagrams/KANBAN.md).

The team's public demo runs in Railway `staging` at `https://healthora.up.railway.app`. [G34 / #66](https://github.com/musainanc/Healthora/issues/66) tracks the decision to keep that environment. [G35 / #67](https://github.com/musainanc/Healthora/issues/67) tracks live verification at the public demo address. The production procedure below applies if the team approves a separate production release in the future.

**Status: quality gate passed on `main`.** The evidence snapshot below is for `b3811d9151d0f6b0e8d2bb90b47843f6e7754e71` from 2026-11-26. Every automated check passed for this SHA, including the SonarQube Quality Gate. Production deployment (G34) follows once the release reviewer records the approved SHA, checks, reviewer, and deployment approval together in #65. Recollect evidence when the candidate changes. The consolidated results are in the [Software Testing Report](../tests/SOFTWARE_TESTING_REPORT.md).

## Required evidence

Open the Actions runs for the candidate and verify their full commit SHA and successful job conclusions. Run the same checks for changes proposed in PRs, then use the exact post-merge commit's `main` runs for the release decision. A green parent workflow is insufficient if a required job was skipped. Failed, canceled, stale, skipped, missing, or still-running required checks block approval. Investigate flaky checks before accepting a rerun and retain links to earlier failures.

| Workflow and exact check names | Snapshot at `b3811d9` |
| --- | --- |
| Healthora CI — `frontend-checks` (lint, tests and build), `backend-checks`, `e2e` (Playwright) | [Passed](https://github.com/musainanc/Healthora/actions/runs/45872189109). 156 frontend, 187 backend and 25 end-to-end tests. |
| Backend SQL integration — `backend-integration` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45872189137). 40 PostgreSQL tests. |
| Dashboard browser checks — `dashboard-browser` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45872189111). 8 browser tests. |
| SonarQube — `coverage`, `sonarqube` | [Quality Gate passed](https://github.com/musainanc/Healthora/actions/runs/45872189306). Security rating A, 0 security hotspots, 87.5% coverage and 0.6% duplication on new code. See [SonarQube results](../tests/quality/SONARQUBE_RESULTS.md). |
| Security checks — `dependency-audit (.)`, `dependency-audit (backend)`, `api-security`, `secrets` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45872189250). 0 high or critical advisories, no leaked secrets, all security and ownership tests passed. |
| Lighthouse CI — `public-baseline` | [Passed](https://github.com/musainanc/Healthora/actions/runs/45872189001). Mobile medians 100 Performance, 92 Accessibility and 100 Best Practices, matching the [T08 baseline](LIGHTHOUSE_BASELINE.md). |
| Backend performance baseline — `staging-baseline` | The [T07 staging baseline](PERFORMANCE_BASELINE.md#railway-staging) met every threshold: dashboard p95 201 ms, 0% HTTP failures. Repeat it on the deployment of the approved candidate. |
| Security checks — `staging-passive-baseline` | The [ZAP penetration test](../tests/non-func-tests/zap-2026-11-26/README.md) of the full stack found no High or Medium alerts after the header fix, and 18 of 18 manual attacks were blocked. The manual staging assessment is recorded in the [security report](SECURITY_REPORT.md#course-approved-human-assessment). Run the staging job on the deployment of the approved candidate. |

Assess security, data ownership, and database transaction findings before approval. Any unresolved critical or high-risk finding, cross-account access, or transaction violation blocks release. Record remaining lower-risk findings with an owner, tracking link, and reviewer disposition. Keep staging runs on synthetic identities and data.

## Release evidence follow-up

The earlier blocker on `main`, a SonarQube Quality Gate failing with a C security rating on new code, was resolved in [PR #114](https://github.com/musainanc/Healthora/pull/114). The first passing `main` analysis is `b3811d9`. The history of the gate and the fixes are recorded in [SonarQube results](../tests/quality/SONARQUBE_RESULTS.md#3-quality-gate-history-on-main).

| Evidence | Status |
| --- | --- |
| SonarQube `main` Quality Gate | Passed at `b3811d9` ([run](https://github.com/musainanc/Healthora/actions/runs/45872189306)). |
| Lighthouse | 100 / 92 / 100 at `b3811d9` ([run](https://github.com/musainanc/Healthora/actions/runs/45872189001)). The same scores were measured locally on 2026-11-26 and in the `d7516ad` CI run. |
| k6 thresholds | Met on Railway staging on 2026-11-23 ([PR #100](https://github.com/musainanc/Healthora/pull/100)). |
| Penetration testing | OWASP ZAP passive and authenticated active scans plus 18 manual attacks on 2026-11-26 ([results](../tests/non-func-tests/zap-2026-11-26/README.md)). Manual staging assessment in the [security report](SECURITY_REPORT.md#course-approved-human-assessment). |
| Production deployment | G34 follows the release reviewer's approval of the candidate SHA in [#65](https://github.com/musainanc/Healthora/issues/65). |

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

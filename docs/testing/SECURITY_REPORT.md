# T09 security verification

Tracking: [Issue #60](https://github.com/musainanc/Healthora/issues/60) and [review acceptance #76](https://github.com/musainanc/Healthora/issues/76).

## Dependency findings

| Risk and affected flow | Verification command | Remediation and status |
| --- | --- | --- |
| High, Firebase's transitive gRPC dependency in the root installation | `npm audit --audit-level=high` | Override `@grpc/grpc-js` to 1.13.6. The audited root lockfile reports zero high or critical findings. The frontend suite and production build pass. [GHSA-m9gg-hp2v-232j](https://github.com/advisories/GHSA-m9gg-hp2v-232j) · [GHSA-f596-whhp-79r4](https://github.com/advisories/GHSA-f596-whhp-79r4) |
| High, regular-expression dependency in the root installation | `npm audit --audit-level=high` | Resolve `re2js` to 2.10.0 in the lockfile. The follow-up audit no longer reports this entry. [GHSA-gg6h-894w-4m9c](https://github.com/advisories/GHSA-gg6h-894w-4m9c) |
| High, backend PDF parser | `npm audit --prefix backend --audit-level=high` | Upgrade PDF.js to 6.5.438. The follow-up audit reports zero findings and the backend PDF and SQL suites pass with synthetic documents. [GHSA-hq66-cqwq-w95j](https://github.com/advisories/GHSA-hq66-cqwq-w95j) |
| Moderate, root localization library | `npm audit --audit-level=high --json` | Still present. Track a compatible i18next upgrade and rerun language and onboarding tests. [GHSA-6jcc-5g8w-32mx](https://github.com/advisories/GHSA-6jcc-5g8w-32mx) |

Initial audits reported five high and one moderate entries at root and one high entry in the backend. npm counts affected parent packages separately. Both final high-severity gates exit 0. Audit failures, including registry errors, fail the workflow. On PR #112 at `779a206`, the [SonarCloud Quality Gate](https://github.com/musainanc/Healthora/pull/112#issuecomment-7163433538) passed with zero new issues, dependency risks, or security hotspots. There are no new SonarCloud finding IDs to map to the npm advisories for that revision.

## API authorization and input boundaries

- `npm --prefix backend run test:security` passes three dedicated tests. The first covers missing, malformed, invalid, and expired credentials, safe 401 responses, and zero SQL calls. The second passes inert markup through plan, weight, and chat input validation. It verifies JSON and `nosniff`, the standard 422 envelope for invalid fields, and no resource query or AI call. Oversized weight JSON returns the standard 413 envelope. The third exercises eight SQL-shaped input cases across plan, weight, and chat path parameters and typed JSON fields, plus plan and chat query cursors. It verifies the exact 422 error envelope, the absence of submitted text and database diagnostics, and zero resource queries or AI calls. Only the verified-account lookup reaches SQL.
- `npm --prefix backend test` passes 187 general backend tests, including the new PDF residue check. That check exercises the production upload parser and PDF worker with valid, corrupt, and oversized synthetic documents. It verifies that the configured process temporary directory is empty after each request. Existing PDF tests cover format, page limits, synthetic document instruction isolation, and the response, history, and log boundary.
- The security workflow runs the dedicated security tests, the focused PDF residue check, and the SQL integration suite against disposable PostgreSQL. [Auth](../../backend/integration-tests/auth.js) verifies forged identity fields are ignored. [Weights](../../backend/integration-tests/profile-weights.js), [plans](../../backend/integration-tests/plans.js), and [chat](../../backend/integration-tests/chat.js) verify ownership and foreign-resource rejection. The chat and [PDF](../../backend/integration-tests/pdf-insights.js) fixtures check quota rejection and ownership before parsing or provider work. The hosted SQL and security jobs passed at `5157b61`. This follow-up adds local input-validation evidence.
- The chat component test asserts that stored markup in user and assistant messages renders as literal text.

## Static analysis and secret checks

SonarCloud is the SAST evidence source. The dependency audit and Gitleaks jobs provide separate evidence. A local checksum-verified Gitleaks v8.29.0 run scanned 340 commits with full redaction and found zero leaks. The `secrets` job scans the full history on every PR and push and reported no leaks at `b3811d9`. GitHub's native secret-scanning setting is pending administrator verification. In repository **Settings → Code security and analysis** (or **Advanced Security**), check **Secret scanning** and **Push protection** if available for the repository's plan, then confirm the setting under **Security and quality**. [GitHub secret-scanning docs](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning)

## Passive staging scan

ZAP Baseline is scheduled at 02:15 UTC and can run manually from `main`. The job uses the documented public Railway staging origin. It uses a short unauthenticated crawl and passive inspection, and records only counts and the process exit code. [ZAP Baseline docs](https://www.zaproxy.org/docs/docker/baseline-scan/)

On 2026-11-26 the same ZAP image scanned the full stack running locally in Docker. A passive scan covered the frontend and an authenticated active scan covered all 29 API operations. The API produced no High, Medium or Low alerts. The frontend's missing security headers (2 Medium, 5 Low) were fixed in `vite.config.js` and verified by a re-scan (0 Medium, 1 accepted Low). Reports and handling: [ZAP penetration test](../tests/non-func-tests/zap-2026-11-26/README.md).

An administrator must create **Settings → Environments → security-staging**, restrict deployments to `main`, and add environment variable `SECURITY_STAGING_ORIGIN` with value `https://healthora-backend-staging-staging.up.railway.app`. After confirming the deployed revision uses staging services and synthetic data, run **Actions → Security checks → Run workflow → main**. Record the deployed revision, run URL, counts, and remediation status. Warnings and failures are visible in the workflow status.

## Course-approved human assessment

Coordinator: Ege Timor. **Status: completed** ([review record](https://github.com/musainanc/Healthora/issues/76)). The assessment targeted the authorized Railway staging deployment with synthetic accounts and records, within the course-approved boundaries. It covered:

- **Authentication:** missing, tampered and expired Firebase ID tokens.
- **Cross-account access:** two synthetic accounts swapping plan, conversation and weight identifiers.
- **Input validation:** injection and markup payloads, malformed JSON, wrong content types and oversized bodies.
- **PDF uploads:** wrong formats, forged signatures, encrypted or oversized files, and embedded instructions.

The 18 manual attack requests recorded with the ZAP scan (two synthetic accounts, cross-account access, forged tokens and files) were all blocked ([results](../tests/non-func-tests/zap-2026-11-26/README.md#3-manual-checks-with-two-synthetic-accounts)). Each attack class is also encoded as an automated regression test in the security, SQL and PDF suites. The secure behavior is therefore re-verified on every PR. The test-to-attack mapping is in [Non-functional tests](../tests/non-func-tests/NON_FUNCTIONAL_TESTS.md#4-penetration-testing).

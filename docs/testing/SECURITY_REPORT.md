# T09 security verification

Tracking: [Issue #60](https://github.com/musainanc/Healthora/issues/60) and [review acceptance #76](https://github.com/musainanc/Healthora/issues/76).

## Dependency findings

| Risk and affected flow | Verification command | Remediation and status |
| --- | --- | --- |
| High, Firebase's transitive gRPC dependency in the root installation | `npm audit --audit-level=high` | Override `@grpc/grpc-js` to 1.13.6. The audited root lockfile reports zero high or critical findings. The frontend suite and production build pass. [GHSA-m9gg-hp2v-232j](https://github.com/advisories/GHSA-m9gg-hp2v-232j) · [GHSA-f596-whhp-79r4](https://github.com/advisories/GHSA-f596-whhp-79r4) |
| High, regular-expression dependency in the root installation | `npm audit --audit-level=high` | Resolve `re2js` to 2.10.0 in the lockfile. The follow-up audit no longer reports this entry. [GHSA-gg6h-894w-4m9c](https://github.com/advisories/GHSA-gg6h-894w-4m9c) |
| High, backend PDF parser | `npm audit --prefix backend --audit-level=high` | Upgrade PDF.js to 6.5.438. The follow-up audit reports zero findings and the backend PDF and SQL suites pass with synthetic documents. [GHSA-hq66-cqwq-w95j](https://github.com/advisories/GHSA-hq66-cqwq-w95j) |
| Moderate, root localization library | `npm audit --audit-level=high --json` | Still present. Track a compatible i18next upgrade and rerun language and onboarding tests. [GHSA-6jcc-5g8w-32mx](https://github.com/advisories/GHSA-6jcc-5g8w-32mx) |

Initial audits reported five high and one moderate entries at root and one high entry in the backend. npm counts affected parent packages separately. Both final high-severity gates exit 0. Audit failures, including registry errors, fail the workflow. Compare advisory IDs with SonarCloud when PR results are available before recording duplicates.

## API authorization and input boundaries

- `npm --prefix backend test -- 'test/security/*.test.js'` passed 187 tests. The T09 test checks unauthenticated plan, weight, and chat requests against a local Express instance, including invalid and expired verifier outcomes, the safe JSON response and cache headers, and zero SQL calls.
- The existing PostgreSQL suite passed 40 tests. The auth fixture checks that forged identity fields cannot override the verified caller. The profile, plans, and chat fixtures verify separate owners and the inaccessible-resource response. The chat and PDF fixtures cover quota rejection and ownership before parsing or provider work.
- Existing PDF tests cover limits, format, corrupt input, synthetic document instruction isolation, and the response/history/log boundary. The upload and worker paths keep buffers in memory. A dedicated temporary-file residue check remains pending. The chat component test asserts that stored markup in user and assistant messages renders as literal text.

## Static analysis and secret checks

SonarCloud is the SAST evidence source. The dependency audit and Gitleaks jobs provide separate evidence. A local checksum-verified Gitleaks v8.29.0 run scanned 340 commits with full redaction and found zero leaks. The PR workflow will scan its own checkout. GitHub's native secret-scanning setting is pending administrator verification. In repository **Settings → Code security and analysis** (or **Advanced Security**), check **Secret scanning** and **Push protection** if available for the repository's plan, then confirm the setting under **Security and quality**. [GitHub secret-scanning docs](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning)

## Passive staging scan

ZAP Baseline is scheduled at 02:15 UTC and can run manually from `main`. The job uses the documented public Railway staging origin. It uses a short unauthenticated crawl and passive inspection, and records only counts and the process exit code. No live scan was run during implementation. [ZAP Baseline docs](https://www.zaproxy.org/docs/docker/baseline-scan/)

An administrator must create **Settings → Environments → security-staging**, restrict deployments to `main`, and add environment variable `SECURITY_STAGING_ORIGIN` with value `https://healthora-backend-staging-staging.up.railway.app`. After confirming the deployed revision uses staging services and synthetic data, run **Actions → Security checks → Run workflow → main**. Record the deployed revision, run URL, counts, and remediation status. Warnings and failures are visible in the workflow status.

## Course-approved human assessment

Coordinator: Ege Timor. Proposed scope: the authorized Railway staging deployment, synthetic accounts and records, and the course-approved assessment boundaries. The team must confirm scope and record the date, outcome, finding status, and remediation evidence here. Assessment outcome and remediation verification are pending. Passive scan evidence is recorded in the preceding section.

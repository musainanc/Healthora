# Staging security checks — 2026-11-29

Security checks of **Railway staging**. They complement the [local-stack penetration test of 2026-11-26](../zap-2026-11-26/README.md). Staging served the `test_work` branch at `f45a88f`, then `3be7be3` after the fix in section 2. It used the staging Firebase project and the staging database. Musa İnanç approved these checks, also on behalf of Ege Timor, who coordinates penetration testing. Claude Code ran them. Only new synthetic accounts (`example.test` addresses) were used. No chat message, plan generation or PDF reading reached the AI provider.

## 1. CSP in the browser, signed out and signed in

A Playwright script opened staging in Chromium and listened for `securitypolicyviolation` events and CSP console errors. It took these steps:

1. Opened the welcome page and checked that the CSP header was served.
2. Tried to sign in with an unknown synthetic e-mail. Firebase answered with the expected "The email address or password is incorrect." message, so the browser reached `identitytoolkit.googleapis.com` under the policy.
3. Created two new accounts, A and B, through the sign-up form.
4. Completed onboarding for both accounts.
5. Opened Overview, Calendar, Nutrition Plans, My Goal and AI Assistant, and opened and closed the profile dialog.
6. Reloaded the page and checked that the session was kept. Logged B out.

**Result: 0 CSP violations** across 21 steps for both accounts.

**What this does not cover:**

- The token-refresh endpoint `securetoken.googleapis.com` is in `connect-src`, but it was not called in these short sessions.
- No AI or PDF flow was exercised on staging, to avoid paid model calls. The local E2E suite runs those flows under the same policy.

## 2. OWASP ZAP passive baseline

Scans ran with `zap-baseline.py` from the digest-pinned image of the [security workflow](../../../../.github/workflows/security.yml): 2-minute spider, passive rules only, run from a workstation.

| Target | Revision | Rules passed | High | Medium | Low | Info | Report |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| Frontend, before fix | `f45a88f` | 63 | 0 | 0 | **2** | 3 | [md](staging-frontend-before-fix.md) · [html](staging-frontend-before-fix.html) · [json](staging-frontend-before-fix.json) |
| Frontend, after fix | `3be7be3` | 64 | 0 | 0 | 1 | 3 | [md](staging-frontend-after-fix.md) · [html](staging-frontend-after-fix.html) · [json](staging-frontend-after-fix.json) |
| API (`/api/v1/health` and the root) | `f45a88f` | 66 | 0 | 0 | 0 | 3 | [md](staging-backend.md) · [html](staging-backend.html) · [json](staging-backend.json) |

| Finding | Risk | Handling |
| --- | --- | --- |
| Strict-Transport-Security header not set (frontend) | Low | **New on staging.** The local scan used plain HTTP, where ZAP does not check HSTS. Fixed in `3be7be3`: `vite preview` now sends `max-age=31536000`, and the E2E header test checks it. The re-scan no longer reports it |
| Cross-Origin-Embedder-Policy missing (frontend) | Low | Accepted with the rationale from 2026-11-26: Healthora needs no cross-origin isolation, and `require-corp` could block the Firebase frame |
| Modern Web Application; cacheability notes (10015, 10049) | Informational | No action. The SPA shell is `no-cache`, and the API sends `no-store` on private JSON |

**CI job.** After `SECURITY_STAGING_ORIGIN` was set on the `security-staging` environment, the dispatched [`staging-passive-baseline` run](https://github.com/musainanc/Healthora/actions/runs/46250966440) reached staging for the first time. It still exited with code 2: without a rules file, `zap-baseline.py` fails on every warning, including the two informational cacheability notes on the API.

This PR adds [`.zap/staging-baseline.conf`](../../../../.zap/staging-baseline.conf), which ignores only rules 10015 and 10049. Run locally against staging with that file, the same command exited 0 (FAIL 0, WARN 0, PASS 67). The job runs from `main`, so it passes in CI only after this PR is merged.

## 3. Manual attacks with two synthetic accounts

The 2026-11-26 attack set was repeated against staging with accounts A and B, through the real Firebase tokens. Raw output: [manual-checks.txt](manual-checks.txt).

| Group | Checks | Observed on staging |
| --- | --- | --- |
| Authentication (PEN-01 to PEN-03) | No token, `Basic` scheme, forged token | 401 in every case |
| Cross-account access (PEN-04 to PEN-09) | A reads, posts to and deletes B's conversation; edits and deletes B's weight; activates a plan it does not own | The same 404 as a missing resource. B's conversation and weight were unchanged afterward |
| Identity override (PEN-10) | `userId` in A's goal update | 422, profile unchanged |
| Input validation (PEN-11 to PEN-13) | SQL-shaped path ID, 3 MiB body, wrong content type | 422, 413, 415 |
| File upload (PEN-14 to PEN-16) | Forged `%PDF-` header, random bytes as `application/pdf`, PDF declared as `text/plain` | 422, 415, 422. No message stored |
| CORS (PEN-18) | Preflight from `https://evil.example` | No `Access-Control-Allow-Origin`. The staging frontend origin, as a control, is granted |
| API headers | `GET /api/v1/health` | HSTS, CSP, `nosniff`, `X-Frame-Options`, `Referrer-Policy` and CORP present |

**17 of 17 checks behaved securely.** PEN-17 (AI quota abuse) was not run on staging because it spends paid Gemini calls. The quota is covered by `ai-rate-limit.test.js`, by the SQL quota suite on every PR, and by the local run of 2026-11-26.

## 4. Not done

- **Staging load tests.** The k6 baseline on the current revision and the staging ramp both need a refreshed performance fixture in the staging database ([procedure](../../../testing/PERFORMANCE_BASELINE.md#before-each-staging-benchmark)).
- **Authenticated active ZAP scan of staging.** Not run. It would write attack payloads into the shared staging database. The same scan ran on the local stack on 2026-11-26.

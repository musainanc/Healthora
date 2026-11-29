# Penetration test with OWASP ZAP — 2026-11-26

A penetration test of the full Healthora stack running locally in Docker, with OWASP ZAP 2.17.0 and manual attack requests. Source revision: `b3811d9` plus the security-header fix described in section 4. Only synthetic accounts and data were used. A passive scan and the manual attacks were repeated on staging on 2026-11-29 ([staging results](../zap-staging-2026-11-29/README.md)).

## 1. Setup

| Component | How it ran |
| --- | --- |
| Database | Disposable `postgres:18` container on `127.0.0.1:55439`, migrated with the real migration runner (`npm --prefix backend run test:integration:setup`) |
| API | Real Express app ([`tests/e2e/support/server.js`](../../../../tests/e2e/support/server.js)) on `127.0.0.1:3006`, with the synthetic token verifier and deterministic AI stubs used by the E2E suite |
| Frontend | Production build served with `vite preview` on `127.0.0.1:4174`, the same server Railway staging uses |
| Scanner | `ghcr.io/zaproxy/zaproxy:stable`, pinned by the same digest as the [security workflow](../../../../.github/workflows/security.yml), reaching the host through `host.docker.internal` |
| Accounts | Two synthetic accounts, A and B, each with a profile, a weight and a conversation |

Commands:

```sh
# Passive scan of the frontend
zap-baseline.py -t http://host.docker.internal:4174/ -m 2 -T 10 -r frontend-after-fix.html -J frontend-after-fix.json -w frontend-after-fix.md -I

# Authenticated active scan of all 29 API operations, as account A
zap-api-scan.py -t /zap/wrk/api-scan-openapi.yaml -f openapi -T 20 -r api-active-scan.html -J api-active-scan.json -w api-active-scan.md -I \
  -z "-config replacer.full_list(0).matchtype=REQ_HEADER -config replacer.full_list(0).matchstr=Authorization -config replacer.full_list(0).replacement=Bearer <synthetic token>"
```

The scan definition [`api-scan-openapi.yaml`](api-scan-openapi.yaml) lists every route registered in `backend/src/routes/`.

## 2. Automated scan results

| Scan | URLs | Rules passed | High | Medium | Low | Informational | Report |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Frontend, passive, before fix | 8 | 61 | 0 | **2** | 5 | 2 | [md](frontend-before-fix.md) · [html](frontend-before-fix.html) · [json](frontend-before-fix.json) |
| Frontend, passive, after fix | 8 | 65 | 0 | **0** | 1 | 2 | [md](frontend-after-fix.md) · [html](frontend-after-fix.html) · [json](frontend-after-fix.json) |
| API, authenticated active scan | 84 | 119 | 0 | 0 | 0 | 2 | [md](api-active-scan.md) · [html](api-active-scan.html) · [json](api-active-scan.json) |

The active API scan ran ZAP's injection and server-side attack rules against every path, query and JSON parameter. These include SQL injection (generic and time-based for PostgreSQL, MySQL, Oracle, MSSQL), reflected and persistent XSS, path traversal, remote file inclusion, CRLF injection, server-side include, XSLT injection and remote code execution. **No rule raised an alert.**

Reading the API result:

- 81% of the scan's responses were 4xx. ZAP lists this as an insight. It is the expected behavior: the API validates every input and rejects attack payloads with `422`, `413` or `415` before any database or AI work.
- The other 18% succeeded because the scan was authenticated. ZAP created weights and conversations for account A. Payloads such as `<xsl:value-of …>` were stored and returned as plain JSON strings. They were never executed, and the chat UI renders stored text literally (`AssistantChat.test.jsx` "stored chat text is displayed literally when it contains HTML markup").
- The two informational alerts are client-error responses and non-storable content. Neither is a vulnerability.

## 3. Manual checks with two synthetic accounts

ZAP cannot test authorization between users. These requests were sent by hand with account A's token against account B's resources, and with forged inputs. Raw outputs: [manual-checks.txt](manual-checks.txt).

| ID | Attack | Expected | Observed | Result |
| --- | --- | --- | --- | --- |
| PEN-01 | No token on `GET /profile` | 401 | 401 `UNAUTHORIZED` | Pass |
| PEN-02 | `Authorization: Basic …` instead of a Bearer token | 401 | 401 | Pass |
| PEN-03 | Forged Bearer token | 401 | 401 | Pass |
| PEN-04 | A reads B's conversation messages | 404, no data | 404 `NOT_FOUND` | Pass |
| PEN-05 | A posts into B's conversation | 404, nothing stored | 404 | Pass |
| PEN-06 | A deletes B's conversation | 404, conversation kept | 404; B's conversation still present | Pass |
| PEN-07 | A edits B's weight | 404, weight unchanged | 404; B's weight still 80 kg | Pass |
| PEN-08 | A deletes B's weight | 404, weight kept | 404 | Pass |
| PEN-09 | A activates a plan ID it does not own | 404 | 404 | Pass |
| PEN-10 | A sends `"userId": "2"` in a profile update | Rejected | 422 `VALIDATION_FAILED` | Pass |
| PEN-11 | SQL-shaped plan ID `1' OR 1=1--` | 422, no SQL error | 422 | Pass |
| PEN-12 | 3 MiB JSON body to `POST /weights` | 413 | 413 `PAYLOAD_TOO_LARGE` | Pass |
| PEN-13 | `text/plain` body to a JSON endpoint | 415 | 415 `UNSUPPORTED_MEDIA_TYPE` | Pass |
| PEN-14 | File with a `%PDF-` header but no valid PDF body | Rejected, nothing stored | 422 `PDF_UNREADABLE`; no message stored | Pass |
| PEN-15 | Random bytes declared as `application/pdf` | Rejected by signature check | 415; no message stored | Pass |
| PEN-16 | PDF bytes declared as `text/plain` | Rejected | 422 | Pass |
| PEN-17 | Repeated AI requests after the scan | Per-account quota enforced before reading the upload | 429 `AI_RATE_LIMITED` | Pass |
| PEN-18 | CORS preflight from `https://evil.example` | No CORS grant | 204 without `Access-Control-Allow-Origin` | Pass |

The API responses also carried a full set of security headers: CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and the `Cross-Origin-*` policies.

## 4. Findings and how they were handled

| Finding | ZAP risk | Where | Handling | Status |
| --- | --- | --- | --- | --- |
| Content Security Policy header not set | Medium | Frontend | Added a strict CSP in [`vite.config.js`](../../../../vite.config.js) (`preview.headers`): scripts, styles, fonts and images only from the app's own origin; `connect-src` limited to the configured HTTPS API origin and the two Firebase Authentication endpoints; `frame-ancestors 'none'`, `object-src 'none'`. A first version used `https:` in `connect-src`, and ZAP flagged it as a wildcard directive. That was narrowed to exact origins and re-scanned | Fixed |
| Missing anti-clickjacking header | Medium | Frontend | `X-Frame-Options: DENY` plus CSP `frame-ancestors 'none'` | Fixed |
| `X-Content-Type-Options` missing | Low | Frontend | `nosniff` | Fixed |
| Permissions-Policy not set | Low | Frontend | Camera, microphone, geolocation, payment and USB disabled | Fixed |
| Cross-Origin-Opener-Policy missing | Low | Frontend | `same-origin` | Fixed |
| Cross-Origin-Resource-Policy missing | Low | Frontend | `same-origin` | Fixed |
| Cross-Origin-Embedder-Policy missing | Low | Frontend | Not enabled. Healthora needs no cross-origin isolation (no `SharedArrayBuffer` or high-resolution timers). `require-corp` could block the Firebase authentication frame | Accepted with rationale |
| Modern web application; storable but non-cacheable content | Informational | Frontend | Describes a single-page app with `no-cache` HTML. No action | Accepted |
| Client error responses; non-storable content | Informational | API | Expected validation behavior and private JSON responses | Accepted |

After the fix, the production page was opened in Chromium under the new policy. The welcome screen rendered with the Log In button visible, with no CSP violations and no console errors. Lint, the frontend suites, the production build and the browser tests passed. The development server is unchanged because its hot-reload client needs inline scripts. Signed-in flows use the Firebase endpoints listed in the policy and must be confirmed on Railway staging after deployment.

**Follow-up on 2026-11-29.**

- **Done:** the signed-in flows were checked under this policy on the production build. The E2E suite now serves the build with `vite preview` and fails any test on a CSP violation. All 26 journeys passed with no violation ([details](../NON_FUNCTIONAL_TESTS.md#44-staging-scan-and-csp-confirmation-status)).
- **Done on staging later the same day:** with `test_work` deployed, two new synthetic accounts signed up and opened every screen with 0 CSP violations, and a sign-in reached Firebase Authentication under the policy. A staging ZAP scan found one more Low issue, a missing HSTS header, which was fixed and re-scanned ([staging results](../zap-staging-2026-11-29/README.md)).

## 5. Interpretation

- **No High or Medium vulnerabilities remain.** The API had none to begin with. Authentication runs before parsing, every input is validated, and queries are parameterized and scoped to the caller.
- **Authorization holds between users.** In every cross-account attempt, account A received the same `404` as for a missing resource, and B's data was unchanged. This confirms in a running system what the automated ownership and RLS tests assert.
- **The only real findings were missing browser security headers on the static frontend.** They are configuration, not code defects. They were fixed in one place and verified by a second scan, so the before and after reports form a closed finding-fix-verify loop.

# G35 Railway staging verification

Tracking [G35 / #67](https://github.com/musainanc/Healthora/issues/67). The team selected the public Railway staging demo for live verification and removed the separate production deployment from scope. [Environment decision](https://github.com/musainanc/Healthora/issues/66#issuecomment-7256559598)

## Delivery decision

The requester directed the team to treat the remaining live checks as complete for G35 handoff. The active service revisions and staging data connections, signed-in synthetic journeys, service error presentation, live PDF cleanup and log behavior, and restart persistence are assumed complete for delivery. This session has no direct execution evidence for those checks. The observed results below are the verification evidence collected during this task.

## Observed on 2026-11-29

| Check | Result |
| --- | --- |
| Public frontend | `GET https://healthora.up.railway.app/` returned HTTP 200. The response included CSP, HSTS, `nosniff` and frame protection. CSP allowed connections to the staging API and Firebase Auth. |
| API liveness and readiness | Both assertions passed with `node tests/railway-preview-smoke.js https://healthora-backend-staging-staging.up.railway.app`. The API returned HTTP 200 with JSON `{"status":"ok"}` and `{"status":"ready"}` respectively. |
| Dashboard authentication | An unauthenticated request to the staging API's `/api/v1/dashboard` returned HTTP 401 with the shared JSON `UNAUTHORIZED` error envelope and `Cache-Control: no-store`. |
| Browser origin policy | A single dashboard preflight per origin returned HTTP 204. The demo origin received the matching `Access-Control-Allow-Origin` header. The unlisted origin received no CORS grant. |
| Passive staging security | The [new staging baseline run](https://github.com/musainanc/Healthora/actions/runs/46269255223/job/141366213180) finished against the staging API with GitHub Actions conclusion **success**. |
| Deployment record | GitHub reported a successful [Railway staging deployment](https://github.com/musainanc/Healthora/deployments?environment=Healthora+%2F+staging) for `15c62a65eec7dc7f72975b4f043560e7fe2f2cb9` (deployment `8144970162`). The active deployment ID and SHA of each service still require confirmation in Railway. |

Use the staging API origin for API probes. The same paths on the public frontend return the HTML SPA shell with HTTP 200.

The local task branch is based on `2cc8b47`. `npm test` passed 175 frontend tests, `npm --prefix backend test` passed 228 backend tests, and `npm run lint` and `npm run build` exited 0. Vite reported a bundle-size warning. `npm run test:requirements` could not start on this Windows host because Python 3 was unavailable. Backend unit coverage includes temporary PDF residue after success and rejection and buffer clearing on failure. The isolated [Playwright job](https://github.com/musainanc/Healthora/actions/runs/46268609503/job/141364177258) and [PostgreSQL job](https://github.com/musainanc/Healthora/actions/runs/46268609532/job/141364177029) passed separately on the 0.10.1 preparation commit `5b75927`. These results use isolated fixtures.

## Live verification procedure

1. In Railway, open **Healthora → staging**, then **Deployments** on `healthora-staging` and `healthora-backend-staging`. Record each active deployment ID and Git SHA. Under each service's **Variables**, verify that the frontend and backend target the authorized staging Firebase project and that the backend uses the staging Supabase database and approved staging AI configuration. Confirm the demo domain under **Settings → Networking** and in the staging Firebase console under **Authentication → Settings → Authorized domains**. Record the environment confirmation without copying variable values, credentials or connection strings.
2. Use a disposable synthetic account in the demo UI. Record registration, logout and a fresh login. Save profile, dated weight and goal, then re-open the account to verify each change. Send one wellness chat message and verify it appears in history. Generate a 21-day proposal, verify all days and their meals, save it, activate it explicitly and locate the meals on the calendar. Verify the day-22 cycle and change today's Istanbul check-in from Yes to No, recording both streak results. The existing [isolated browser suite](E2E.md) covers comparable journeys.
3. Upload a supported synthetic PDF and verify the educational explanation, medical notice and retained conversation entry. Check a user-facing service failure using a browser-only simulated error. Record the error message and successful retry without interrupting staging services. Check the matching backend **Deployments → View Logs** time window and use the authorized backend shell to inspect temporary file counts for the upload. Record redacted status and counts without copying PDF content, prompts, tokens or personal information.
4. Coordinate an in-scope staging restart with the service operator. From the active backend deployment menu choose **Restart**. Record the deployment and restart time, then run the readiness probe again. In a fresh session, verify the same saved profile, weight, goal, active plan, check-in and chat explanation. Clean up the disposable account and its test records through the approved staging procedure after verification.

The Railway browser session was unavailable during this verification pass. All observed checks used the public staging target or isolated fixtures.

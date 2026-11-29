# T07 backend performance baseline

The [T07 task](https://github.com/musainanc/Healthora/issues/52) measures the G23 dashboard API, calendar, and progress against PostgreSQL, with the public health endpoint as a separate smoke check.

## Workload and thresholds

Use Grafana k6 1.5.0. The runner calls health first, then runs dashboard, calendar, and progress sequentially in each protected iteration. Each phase uses five virtual users for 30 seconds with one second between iterations. At most five requests are in flight. Calendar reads six Istanbul dates ending on the run's start date. The protected checks confirm the expected plan, calendar history, and weight and goal fields. The fixture includes 21 days with three meals each, four check-ins, three weights, a profile, and a weight-loss goal.

| Endpoint | Initial p95 ceiling | HTTP failure rate | Response checks |
| --- | ---: | ---: | ---: |
| `GET /api/v1/health` | 700 ms | < 1% | 100% |
| `GET /api/v1/dashboard` | 900 ms | < 1% | 100% |
| `GET /api/v1/calendar` | 800 ms | < 1% | 100% |
| `GET /api/v1/progress` | 600 ms | < 1% | 100% |

Each endpoint must receive at least one request. The dashboard has its own k6 metric series, including p95, request count and rate, HTTP failures, and response-check failures. It is also possible to compare those values with other endpoints in the exported JSON or CSV. A threshold breach makes k6 and the workflow exit nonzero. An unsuccessful health run stops the runner before token acquisition.

The ceilings are starter budgets for this bounded workload. Record multiple runs from the same Railway revision and deployment configuration before agreeing on staging ceilings with the team. Compare p95, errors, and observed request rate between runs. The observed rate describes this paced workload. Determining maximum capacity requires a separately planned test.

## Local run

Install k6 1.5.0 from the [Grafana release](https://github.com/grafana/k6/releases/tag/v1.5.0) and install backend dependencies with `npm ci --ignore-scripts --prefix backend`. Prepare the disposable `healthora_e2e` PostgreSQL database using the [E2E setup](E2E.md) through the database setup command. Keep its `T06_DATABASE_URL` exported. The local runner starts real Express on an available loopback port, uses the existing synthetic identity verifier, and removes that run's fixture afterward.

```bash
node --test tests/performance/config.test.js tests/performance/k6.test.mjs
PERF_SMOKE=1 node tests/performance/local.mjs
PERF_OUTPUT_DIR="$(mktemp -d)" node tests/performance/local.mjs
```

`PERF_SMOKE=1` runs one iteration per phase. Omit it for the baseline. `PERF_PROFILE=ramp` runs a short stress profile instead of the paced baseline: each phase ramps to 10, 25 and 50 virtual users over 90 seconds, holds 50 users for 30 seconds and ramps down, with the same thresholds and checks. The ramp runs only in local mode, because it multiplies the request rate on shared staging; the runner rejects it for the staging origin. The [2026-11-29 ramp results](../tests/non-func-tests/k6-local-ramp-2026-11-29.md) are recorded with the test report. Set `PERF_K6_BIN` to the executable's absolute path if k6 is outside PATH. Default report directories are temporary. The runner prints the location of `health.csv`, `health.json`, `api.csv`, `api.json`, and `run.json`. The CSV files contain metric samples and the JSON files contain aggregate measurements and run metadata. Credentials and response bodies are excluded from these reports.

## One-time staging setup

1. In Railway, select the **staging** environment and **healthora-backend-staging** service. Confirm the deployment revision contains G23 and uses the approved non-production database and staging Firebase project. Follow the existing [G06 preview guide](../backend/G06_RAILWAY_PREVIEW.md).
2. In that Firebase project, open **Build → Authentication → Sign-in method** and verify **Email/Password** is enabled for the staging project. In **Users → Add user**, create a dedicated synthetic email/password identity and copy its UID. In **Project settings → General**, obtain the project's Web API key used by the staging client. The runner signs in once per run via the [Firebase Auth REST API](https://firebase.google.com/docs/reference/rest/auth#section-sign-in-email-password) and checks that the returned UID matches the configured fixture.
3. In GitHub, open **Settings → Secrets and variables → Actions**. Under **Variables → New repository variable**, set `PERF_BASE_URL` to `https://healthora-backend-staging-staging.up.railway.app` and `PERF_FIXTURE_UID` to the fixture UID. Under **Secrets → New repository secret**, add `PERF_FIREBASE_API_KEY`, `PERF_FIXTURE_EMAIL`, and `PERF_FIXTURE_PASSWORD`. Only the canonical G06 HTTPS origin is accepted in the staging runner and k6 scripts. Requests do not follow redirects.

## Before each staging benchmark

1. Immediately before each direct or GitHub Actions run, open **SQL Editor → New query** in the authorized staging Supabase project. Use the same dedicated Firebase UID configured in `PERF_FIXTURE_UID`. Place [fixture.sql](../../tests/performance/fixture.sql) inside the transaction below and run it. This creates the fixture on the first run and fills any missing check-ins for the four most recent completed Istanbul dates on later runs. If Istanbul midnight passes before the benchmark starts, refresh again. This keeps at least three answers inside the six-date calendar window.

   ```sql
   BEGIN;
   SELECT set_config('healthora.performance_fixture_uid', 'REPLACE_WITH_STAGING_FIREBASE_UID', true);
   -- Paste fixture.sql here.
   COMMIT;
   ```

2. Once the workflow is on `main`, select **Actions → Backend performance baseline → Run workflow → main**. Enter the full commit SHA from the verified Railway deployment. For a direct run, provide the staging settings and deployed SHA to `node tests/performance/staging.mjs`. Save the results and record the workflow link when available, deployed revision, run date, runner and deployment configuration, request counts and rates, p95, HTTP failure rates, and response-check failures. Compare repeat runs before adjusting the initial ceilings. The verified staging run is release evidence for T10.

## Recorded measurements

### Railway staging

On 2026-11-23 the direct staging runner at `edd5f8a` exited 0 with k6 1.5.0 against the [Amsterdam Railway deployment](https://railway.com/project/9a43bb9c-8ce5-4644-9a1d-1eb5e1e442de/service/00338e5f-3138-42e7-bf34-631b5dfb5b15?id=64c46ee1-6aaa-4d66-9734-ea806f3853bf) of commit `6c0a5f5f7f235eb97c035cc40f7f687ceeea79f6`. The Supabase pooler was in Frankfurt. Each phase ran five virtual users for 30 seconds. Railway health and database readiness returned HTTP 200. The run produced CSV samples and JSON summaries. [PR verification record](https://github.com/musainanc/Healthora/pull/100)

| Endpoint | Requests | Requests/s | p95 | p95 ceiling | HTTP failures | Failed response checks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Health | 145 | 4.71 | 77.17 ms | 700 ms | 0% | 0 |
| Dashboard | 115 | 3.80 | 201.14 ms | 900 ms | 0% | 0 |
| Calendar | 115 | 3.80 | 92.56 ms | 800 ms | 0% | 0 |
| Progress | 115 | 3.80 | 99.40 ms | 600 ms | 0% | 0 |

Two earlier Virginia runs at `145a164` exceeded the dashboard ceiling at 1,698.70 ms and 1,508.03 ms. The deployment moved to Amsterdam. The deployed revisions differ only in Kanban documentation, and the k6 thresholds stayed the same.

### Local repeatability

A local run on 2026-11-23 used the T07 working tree based on `fb55f41`, k6 1.5.0, Node.js 24.21.0, and PostgreSQL 18.7 on macOS arm64. Express and PostgreSQL ran on loopback on the same machine. Each phase used five VUs for 30 seconds.

| Endpoint | Requests | Requests/s | p95 | HTTP failures | Failed response checks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Health | 150 | 4.99 | 3.35 ms | 0% | 0 |
| Dashboard | 150 | 4.93 | 11.20 ms | 0% | 0 |
| Calendar | 150 | 4.93 | 4.26 ms | 0% | 0 |
| Progress | 150 | 4.93 | 2.84 ms | 0% | 0 |

The run produced both JSON summaries and raw CSV samples. In the negative smoke test, a synthetic health HTTP 503 caused k6 to exit 99 and the runner stopped before starting the authenticated phase.

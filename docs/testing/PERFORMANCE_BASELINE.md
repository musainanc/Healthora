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

`PERF_SMOKE=1` runs one iteration per phase. Omit it for the baseline. Set `PERF_K6_BIN` to the executable's absolute path if k6 is outside PATH. Default report directories are temporary. The runner prints the location of `health.csv`, `health.json`, `api.csv`, `api.json`, and `run.json`. The CSV files contain metric samples and the JSON files contain aggregate measurements and run metadata. Credentials and response bodies are excluded from these reports.

## First authorized staging run

1. In Railway, select the **staging** environment and **healthora-backend-staging** service. Confirm the deployment revision contains G23 and uses the approved non-production database and staging Firebase project. Follow the existing [G06 preview guide](../backend/G06_RAILWAY_PREVIEW.md).
2. In that Firebase project, open **Build → Authentication → Sign-in method** and verify **Email/Password** is enabled for the staging project. In **Users → Add user**, create a dedicated synthetic email/password identity and copy its UID. In **Project settings → General**, obtain the project's Web API key used by the staging client. The runner signs in once per run via the [Firebase Auth REST API](https://firebase.google.com/docs/reference/rest/auth#section-sign-in-email-password) and checks that the returned UID matches the configured fixture.
3. In the authorized staging Supabase project, open **SQL Editor → New query**. Place the contents of [fixture.sql](../../tests/performance/fixture.sql) between the second and last lines below and run the complete transaction. Leave the account dedicated to performance. Rerunning the seed refreshes the last four check-in dates for the same plan.

   ```sql
   BEGIN;
   SELECT set_config('healthora.performance_fixture_uid', 'REPLACE_WITH_STAGING_FIREBASE_UID', true);
   -- Paste fixture.sql here.
   COMMIT;
   ```

4. In GitHub, open **Settings → Secrets and variables → Actions**. Under **Variables → New repository variable**, set `PERF_BASE_URL` to `https://healthora-backend-staging-staging.up.railway.app` and `PERF_FIXTURE_UID` to the fixture UID. Under **Secrets → New repository secret**, add `PERF_FIREBASE_API_KEY`, `PERF_FIXTURE_EMAIL`, and `PERF_FIXTURE_PASSWORD`. Only the canonical G06 HTTPS origin is accepted in the staging runner and k6 scripts. Requests do not follow redirects.
5. Once the workflow is on `main`, select **Actions → Backend performance baseline → Run workflow → main**. Enter the full commit SHA from the verified Railway deployment. This workflow is manual and single-run for staging. Download the performance artifact and record the workflow link, deployed revision, run date, runner and deployment configuration, request counts and rates, p95, HTTP failure rates, and response-check failures here. Compare repeat runs before adjusting the initial ceilings. The verified staging run is release evidence for T10.

## Recorded measurements

A local run on 2026-11-23 used the T07 working tree based on `fb55f41`, k6 1.5.0, Node.js 24.21.0, and PostgreSQL 18.7 on macOS arm64. Express and PostgreSQL ran on loopback on the same machine. Each phase used five VUs for 30 seconds.

| Endpoint | Requests | Requests/s | p95 | HTTP failures | Failed response checks |
| --- | ---: | ---: | ---: | ---: | ---: |
| Health | 150 | 4.99 | 3.35 ms | 0% | 0 |
| Dashboard | 150 | 4.93 | 11.20 ms | 0% | 0 |
| Calendar | 150 | 4.93 | 4.26 ms | 0% | 0 |
| Progress | 150 | 4.93 | 2.84 ms | 0% | 0 |

The run produced both JSON summaries and raw CSV samples. In the negative smoke test, a synthetic health HTTP 503 caused k6 to exit 99 and the runner stopped before starting the authenticated phase.

The authorized Railway staging run is pending fixture and Actions configuration. Record the staging results separately from the local repeatability check.

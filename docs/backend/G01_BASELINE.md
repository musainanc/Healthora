# G01 — Infrastructure baseline

[Issue #23](https://github.com/musainanc/Healthora/issues/23) · Baseline commit `4bc9fc0` · Windows, Node.js 24.14.0, PostgreSQL 18

## Implementation inventory

| Area | Observed | Next integration |
| --- | --- | --- |
| React and Firebase | `src/App.jsx` switches between the signed-out flow and dashboard using Firebase auth state. The welcome, login, registration and password-reset flows use `src/services/firebase.js`. The auth regression suite mocks Firebase. | G03 adds server-side token verification and account bootstrap. G04 adds the shared API client and ID-token forwarding. G11 connects authentication and onboarding. |
| Dashboard | `src/components/Dashboard.jsx` consumes `src/services/dashboardData.js` fixtures. Calendar and goal calculations exist locally. | G07 removes the fixture dependency. G08 supplies profile and weight persistence. G09, G13 and G16 supply plan persistence, calendar data and check-ins. G24 connects dashboard cards. |
| Express | `backend/src/server.js` starts the app and manages the PostgreSQL pool. The mounted API exposes liveness and readiness. | Add protected routes under `/api/v1`. Resolve the verified Firebase UID to `app_users.id` and use it to scope persistence. G10, G15 and G26 supply chat, AI integration and transient PDF handling. |
| SQL | The authoritative migration is `database/migrations/001_v2_nine_table_schema.sql`. Hosted migration history is under `supabase/migrations/`. | Apply the authoritative migration to disposable test databases, with the Supabase roles and JWT helper provided by the test environment. |

The tracked checkout served as the implementation source for this review. The repository contains no tracked ZIP. The five contracts in this directory govern later integrations. In particular, the frontend should use Express for writes, and the AI contract keeps explicit save and activation separate. The contribution guide summarizes direct Data API blocking, while the SQL grants authenticated users scoped reads via RLS. Hosted Data API exposure and Third-Party Auth settings require separate confirmation.

## Verification

| Command or check | Result |
| --- | --- |
| `npm ci` and `npm --prefix backend ci` | Both installed successfully from their lockfiles. The frontend install reported Node engine warnings for locked jsdom and w3c-xmlserializer, plus five high-severity audit findings. The backend install reported zero audit findings. |
| `npm test` | 32 passed (13 dashboard, 10 auth, 9 i18n). The first run failed in dashboard navigation because `react-i18next` was missing locally. |
| `npm run lint` | Exit 0 with two unused-variable warnings in the legacy `tests/functional.test.js` file. |
| `npm run build` | Exit 0, 78 modules transformed. The first run failed because `i18next` was missing locally. |
| `npm --prefix backend test` | Two `node --test` tests passed, covering invalid startup config, liveness 200 without querying PostgreSQL, readiness 503 with a safe payload, CORS and API 404. The first run failed because `cors` was missing locally. |
| `npm run test:requirements` | Exit 1 because `python3` was unavailable. |
| `npm --prefix backend run migrate` twice against a disposable loopback cluster | Applied the initial migration once, then reported no pending migrations. The cluster used local `anon`, `authenticated`, and `service_role` roles and a stub `auth.jwt()` returning an empty JSON object. |
| PostgreSQL catalog and Express startup on loopback | All nine application tables had RLS enabled and nine `read_own_rows` policies existed. With the real local pool, `GET /api/v1/health` returned `200 {"status":"ok"}` and `GET /api/v1/ready` returned `200 {"status":"ready"}`. The cluster was stopped after verification. |

Root scripts are `dev`, `build`, `preview`, `lint`, `test`, `test:dashboard`, `test:auth`, `test:i18n` and `test:requirements`. Backend scripts are `start`, `dev`, `migrate` and `test`. The default test command excludes the legacy functional file and Python traceability check. No tracked GitHub Actions workflow was present.

## Open checks and follow-up

- **G01 hosted schema evidence.** The contribution guide records deployment, and the hosted migration is tracked. A current hosted catalog check is still pending. A project member with access can open the Supabase dashboard, select Healthora, open **SQL Editor → New query**, and run the metadata-only query below. Attach the nine table names and their RLS and policy counts to #23. Keep tests and migration execution on disposable PostgreSQL.

```sql
SELECT t.tablename, t.rowsecurity, count(p.policyname) AS read_own_rows_policies
FROM pg_tables AS t
LEFT JOIN pg_policies AS p
  ON p.schemaname = t.schemaname AND p.tablename = t.tablename
  AND p.policyname = 'read_own_rows'
WHERE t.schemaname = 'public'
  AND t.tablename IN (
    'app_users', 'user_profiles', 'weight_measurements', 'nutrition_plans',
    'plan_days', 'plan_meals', 'plan_check_ins', 'ai_conversations', 'ai_messages'
  )
GROUP BY t.tablename, t.rowsecurity
ORDER BY t.tablename;
```

- **[T01, #24](https://github.com/musainanc/Healthora/issues/24).** Reconcile legacy functional tests and Python traceability with Revision 2. Record supported Node and Python versions, and triage the frontend install audit findings.
- **[T05, #29](https://github.com/musainanc/Healthora/issues/29).** Automate isolated migrations and check synthetic persistence, RLS visibility for distinct users, cross-owner write rejection, and the readiness path with a real local pool.

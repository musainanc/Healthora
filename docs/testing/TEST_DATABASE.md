# Isolated PostgreSQL integration tests

[T05](https://github.com/musainanc/Healthora/issues/29) runs the real Healthora migration and backend integration tests in the `backend-integration` job on the [CI schedule](TEST_PLAN.md#automated-checks-and-ci-triggers). The job replaces the chat-only SQL job and continues to run its tests. Each run gets a disposable PostgreSQL 18 service on the runner with synthetic credentials and a dynamically published port. Review the result alongside `frontend-checks` and `backend-checks` before merging. [Workflow](../../.github/workflows/integration.yml)

The setup command accepts `TEST_DATABASE_URL` for a fresh loopback database with an explicit username, password, and database name. Setup and test runs both use port `5432` when the URL omits a port. Setup loads the [test-only Supabase compatibility SQL](../../backend/integration-tests/supabase-compat.sql), then invokes the unchanged migration runner. The migration process gets its database settings from the validated URL and a temporary environment path. Use a dedicated local cluster that you can discard after the run.

After a successful migration, setup marks the disposable database with a PostgreSQL database comment. The integration command and standalone SQL suites check that marker before creating fixture data. If you previously migrated a test database by hand, create a fresh database and use the setup command.

## Run locally

From the repository root, use Node.js 22 or later and a working Docker installation. Start a disposable PostgreSQL service bound to your computer.

```sh
npm ci --prefix backend
docker run --rm -d --name healthora-t05-postgres -e POSTGRES_PASSWORD=local-test-password -e POSTGRES_DB=healthora_integration_test -p 127.0.0.1:55432:5432 postgres:18
docker exec healthora-t05-postgres pg_isready -h 127.0.0.1 -U postgres -d healthora_integration_test
```

Once `pg_isready` reports `accepting connections`, run setup and the integration suite. The setup command must succeed before running tests.

```sh
export TEST_DATABASE_URL='postgresql://postgres:local-test-password@127.0.0.1:55432/healthora_integration_test'
npm run test:integration:setup --prefix backend && npm run test:integration --prefix backend
```

In PowerShell, set the same value with `$env:TEST_DATABASE_URL = 'postgresql://postgres:local-test-password@127.0.0.1:55432/healthora_integration_test'`, then run the two npm commands separately. A fresh PostgreSQL cluster managed outside Docker also works with an explicit loopback `TEST_DATABASE_URL`. The setup role needs permission to create the test roles and schema and to assume `service_role` and `authenticated`.

Run `npm run test:integration --prefix backend` again to repeat the checks against that cluster. Each test rolls back its synthetic writes or removes its fixture accounts. To reset the schema, stop the disposable container with `docker stop healthora-t05-postgres` and start a new one. The `--rm` option removes the stopped container and its anonymous data volume. Only stop the container you created for this suite.

## Coverage and extension

| Area | What runs against PostgreSQL |
| --- | --- |
| Schema and migration ledger | Nine application tables, source checksums, row-level security, and denied anonymous reads |
| Authorization and constraints | Two synthetic accounts with profiles, weights, 21-day plans, meals, check-ins, conversations, and messages. SQL reads use the `authenticated` role, while relationship and uniqueness constraints are tested under `service_role`. |
| Rollback | A transaction containing an incomplete plan fails at commit and leaves no account, plan, day, or meal. |
| Endpoints | Firebase bootstrap, profiles, weights, and chat exercise Express with a real database, synthetic token claims, and a deterministic chat reply adapter. Liveness and readiness assertions cover a reachable database and a real failed SQL connection. |

`npm test --prefix backend` runs the regular suite with test doubles and requires no PostgreSQL service. Add SQL-focused cases under `backend/test/integration/`. The existing [endpoint suites](../../backend/integration-tests/) run through the same integration command. Use synthetic accounts and deterministic external-service adapters for new endpoints. Keep production URLs, Firebase credentials, and real health records out of the test environment and artifacts.

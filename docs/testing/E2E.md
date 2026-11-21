# Browser end-to-end tests

The root Playwright configuration runs the real React app in Chromium and forwards its API calls to the real Express app. Express uses a disposable PostgreSQL database and the repository migration runner. Playwright waits for the frontend and the API readiness probe before opening a page.

## Run locally

Use Node.js 22 or later and a dedicated local PostgreSQL instance. The CI service uses PostgreSQL 16. The example starts a disposable instance on loopback. Its test-only trust authentication is limited to that instance. Production credentials, Firebase projects, and health records must stay out of this suite.

```bash
docker run --rm -d --name healthora-t06 \
  -p 127.0.0.1:55439:5432 \
  -e POSTGRES_USER=healthora_e2e -e POSTGRES_DB=healthora_e2e \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:16

npm ci
npm ci --prefix backend
npx playwright install chromium

T06_DATABASE_URL=postgresql://healthora_e2e:unused@127.0.0.1:55439/healthora_e2e npm run test:e2e

docker stop healthora-t06
```

On Linux runners without browser system dependencies, use `npx playwright install --with-deps chromium` in place of the install command. Use `npx playwright test` with the same database URL to invoke the root configuration directly. Ports 4174 and 3006 must be free. The username and database in the URL must both equal `healthora_e2e`. Specify the port and use a fixture password or the `unused` placeholder when using trust authentication.

The test server adds the Supabase-compatible roles and `auth.jwt()` to the disposable database, then applies the existing migration. Express queries run as `service_role`, and the E2E fixture deletes its own synthetic account and cascaded profile after each test. The local test Firebase adapter persists a signed-in fixture across reloads. The test Vite configuration isolates environment files, and the browser fixture blocks requests outside the local frontend. The local AI stub at `POST /__e2e/ai/chat` returns a fixed response for future integration tests.

## Extend the suite

The current tests cover signed-out navigation, account bootstrap, onboarding, profile persistence across reload and sign-in, and the local AI fixture. Add scenarios under `tests/e2e/` as G14, G17, G19, G20, G21, G24, G25, and G27 land. Extend the user journey through profile edits, plan, calendar, daily check-in, streak, and synthetic PDF. Use a unique fixture identity and clean up each scenario's records. Send future AI calls to the local stub with deterministic fixtures. Keep the existing focused browser tests available via `npm run test:dashboard:browser`.

The `e2e` job runs on every push and pull request. On a browser failure it uploads only screenshots and trace archives with fixture credentials redacted. The browser uses synthetic data, and trace source collection is disabled. For local investigations, prepare shareable copies before opening or sharing artifacts.

```bash
python3 tests/e2e/support/prepare-artifacts.py \
  node_modules/.cache/healthora-e2e/results /tmp/healthora-e2e-artifacts
npx playwright show-trace /path/to/sanitized/trace.zip
```

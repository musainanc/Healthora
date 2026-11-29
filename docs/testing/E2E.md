# Browser end-to-end tests

The root Playwright configuration builds the React app for production and serves it with `vite preview`, the server Railway staging uses, so every journey runs under the production Content-Security-Policy and security headers from [`vite.config.js`](../../vite.config.js). Preview forwards the API calls to the real Express app. Express uses a disposable PostgreSQL database and the repository migration runner. Playwright waits for the frontend and the API readiness probe before opening a page.

## Run locally

Use Node.js 22 or later and a dedicated local PostgreSQL instance. The CI service uses PostgreSQL 18. The example starts a disposable instance on loopback. Its test-only trust authentication is limited to that instance. Production credentials, Firebase projects, and health records must stay out of this suite.

```bash
docker run --rm -d --name healthora-t06 \
  -p 127.0.0.1:55439:5432 \
  -e POSTGRES_USER=healthora_e2e -e POSTGRES_DB=healthora_e2e \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:18

npm ci --ignore-scripts
npm ci --ignore-scripts --prefix backend
./node_modules/.bin/playwright install chromium

# Wait for pg_isready to report "accepting connections" before running setup.
docker exec healthora-t06 pg_isready -h 127.0.0.1 -U healthora_e2e -d healthora_e2e
export T06_DATABASE_URL="postgresql://healthora_e2e:$(openssl rand -hex 16)@127.0.0.1:55439/healthora_e2e"
TEST_DATABASE_URL="$T06_DATABASE_URL" npm --prefix backend run test:integration:setup
npm run test:e2e

docker stop healthora-t06
```

On Linux runners without browser system dependencies, use `./node_modules/.bin/playwright install --with-deps chromium` in place of the install command. Ports 4174 and 3006 must be free. The username and database in the URL must both equal `healthora_e2e`. Specify the port and use a fixture password or a generated placeholder with trust authentication. Prepare each fresh PostgreSQL instance once. Reruns against the same prepared instance only need `T06_DATABASE_URL` and `npm run test:e2e`.

The shared SQL integration setup creates the Supabase-compatible roles and `auth.jwt()`, applies the migrations and marks the database as disposable. The test server checks that marker before starting Express. Express queries run as `service_role`, and the E2E fixture deletes its own synthetic account and cascaded profile after each test. The local test Firebase adapter persists a signed-in fixture across reloads. The test Vite configuration isolates environment files, and the browser fixture blocks requests outside the local frontend. The test server injects a deterministic `generateReply` function into Express. The chat scenario authenticates a synthetic account, sends a message via the real conversation API, and reads the stored reply from message history.

## Extend the suite

The 26 tests in eight spec files cover the full user journey and the security headers. They include signed-out navigation and deep links, account bootstrap and onboarding, profile persistence across reload and sign-in, navigation and browser history across accounts, the dashboard snapshot and chart, plan preview, revision, save and activation, the cyclic calendar with archived and active plans, daily check-ins, chat with retry, and synthetic PDF uploads. A shared fixture fails any test whose pages report a CSP violation, and [`security-headers.spec.js`](../../tests/e2e/security-headers.spec.js) checks the served policy. Set `E2E_DEV_SERVER=1` to debug with the Vite dev server instead; it sends no security headers, so the header test is skipped. When adding scenarios, use a unique fixture identity and clean up each scenario's records. Inject deterministic AI responses at the service boundary when covering additional application routes. Keep the existing focused browser tests available via `npm run test:dashboard:browser`.

The `e2e` job follows the [CI schedule](TEST_PLAN.md#automated-checks-and-ci-triggers). On a browser failure it uploads only screenshots and trace archives with fixture credentials redacted. The browser uses synthetic data, and trace source collection is disabled. For local investigations, prepare shareable copies before opening or sharing artifacts.

```bash
python3 tests/e2e/support/prepare-artifacts.py \
  node_modules/.cache/healthora-e2e/results /tmp/healthora-e2e-artifacts
./node_modules/.bin/playwright show-trace /path/to/sanitized/trace.zip
```

# Healthora Backend

This Node.js and Express application is the Healthora API for CMPE 331. It includes PostgreSQL connection and migration management, public operational probes, and Firebase-authenticated account endpoints. Install Node.js 22.13.0 or newer before running the commands below.

## Install and configure

Run from the repository root in PowerShell.

```powershell
cd backend
npm ci
Copy-Item .env.example .env
notepad .env
```

Set `PORT` and either `DATABASE_URL` or `PGHOST`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD`. `PGPORT` defaults to `5432`. `HOST` defaults to `127.0.0.1`. Set `HOST=0.0.0.0` when a hosting environment must reach the process on a container interface. `CORS_ALLOWED_ORIGINS` is a comma-separated list of exact HTTP(S) origins. An empty list grants no browser origins cross-origin access. Process environment variables take precedence over the local `.env` file. Set `HEALTHORA_ENV_FILE` to load another file for a specific command.

Set the backend `FIREBASE_PROJECT_ID` to the Firebase **Project ID** shown under **Project settings → General** in the project used by the frontend. The Admin SDK verifies signed Firebase ID tokens for this project using Google's public signing certificates. The HTTP server refuses to start when `FIREBASE_AUTH_EMULATOR_HOST` is set to a nonempty value. The migration CLI requires only database configuration. [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

Use the PostgreSQL connection URI from Supabase Connect. Direct connections or the session pooler are suitable for this persistent server and the migration runner. Use `PGSSL_MODE=verify-full` for Supabase, which is also the default if omitted. If the server CA is outside Node's trust store, download the trusted CA from the provider and set `PGSSL_CA_FILE` to its PEM path. The backend enforces its TLS settings even when the URI includes `sslmode=require`. Set `PGSSL_MODE=disable` only for local PostgreSQL without TLS. Keep database credentials in backend runtime configuration. [Supabase connections](https://supabase.com/docs/guides/database/connecting-to-postgres) ? [node-postgres TLS](https://node-postgres.com/features/ssl)

## Migrate a fresh environment

Point `.env` at the intended test or development database. The original H1 migration expects a Supabase environment with `auth.jwt()` and the `anon`, `authenticated`, and `service_role` roles already available. Use a fresh Supabase project or local Supabase stack whose nine application tables have yet to be created.

```powershell
npm run migrate
npm run migrate
```

The second run reports `No pending migrations.` The runner discovers only regular `*.sql` files directly under `database/migrations/`, sorts by filename, and records committed files in `healthora_internal.schema_migrations` with a SHA-256 checksum. Checksums normalize Windows and Unix line endings. Keep applied files immutable, use ascending filenames, and keep migration SQL compatible with execution inside a transaction. The runner owns the transaction and uses an advisory lock to serialize concurrent invocations. For new migrations, the target role needs permission to create or alter the required database objects and write the ledger. [H1 data model and migration directories](../docs/backend/DATA_MODEL.md#u1-migration)

## Baseline the existing hosted Healthora project

The existing hosted database already contains the H1 v2 schema. Confirm that the target is the intended project and its recorded Supabase transition completed. With the migration role configured, run the baseline before using the runner for future migrations.

```powershell
npm run migrate -- --baseline
```

Baseline records only `001_v2_nine_table_schema.sql`. It checks for the nine RLS-enabled tables, the active-plan and weight indexes, and the validated check-in ownership foreign key before writing the ledger. These checks detect missing baseline objects and do not constitute a full schema comparison. Baseline skips the application DDL and is safe to repeat. The runner uses its own ledger. Supabase migration history remains managed separately.

## Start and verify

```powershell
npm test
npm start
```

In another terminal, using the port configured in `.env`:

```powershell
curl.exe -i http://127.0.0.1:3000/api/v1/health
curl.exe -i http://127.0.0.1:3000/api/v1/ready
```

Health returns HTTP 200 when Express responds. Readiness returns HTTP 200 when PostgreSQL answers `SELECT 1` and HTTP 503 with the shared error envelope on connection or query failure. Readiness covers connectivity and does not require the application tables. To exercise unavailable-DB behavior, start the server with an unused local PostgreSQL port and repeat the requests. Stop the server with Ctrl+C. Shutdown drains HTTP connections and closes the database pool.

Run the isolated missing-environment check from `backend/`:

```powershell
npm test -- --test-name-pattern "startup fails"
```

It starts the backend with an empty environment and verifies a nonzero exit and messages naming `PORT` and the database settings. Request logs record status and duration. Error responses use the shared API envelope with public messages. [Shared API contract](../docs/backend/API_CONTRACT.md)

## Firebase account endpoints and Supabase access

The browser should use Express as the application API. Disable the Supabase Data API if no approved consumer needs it. If another approved consumer requires it, restrict the exposed schemas and effective grants. Keep the H1 RLS policies enabled and keep `healthora_internal` outside exposed schemas. Verify browser roles cannot reach application data through a separate Data API path unless that access is explicitly intended. Keep the migration credentials separate from runtime credentials where possible and grant the runtime role only the database permissions required by its operations. [Supabase Data API security](https://supabase.com/docs/guides/api/securing-your-api)

A Firebase token sent to Express does not automatically set a role or JWT claims on a direct `pg` connection. The PostgreSQL role's grants and RLS behavior still apply, and a role with `BYPASSRLS` can bypass row policies. H2 verifies the ID token, bootstraps or finds the account through `app_users.firebase_uid`, and exposes the resolved `app_users.id` to protected handlers. Send `Authorization: Bearer <FIREBASE_ID_TOKEN>` to `POST /api/v1/auth/bootstrap` and use `GET /api/v1/users/me` to read the caller's account after bootstrap. The health and readiness probes are public. [H2 API contract](../docs/backend/API_CONTRACT.md#h2--firebase-identity-and-application-account)

## Configure Gemini chat

The chat message endpoint and plan proposals use Gemini when `GEMINI_API_KEY` is set on the backend service. `GEMINI_MODEL` defaults to `gemini-3.8-flash`, the newest stable Flash model, because the project uses a paid Tier 1 key. `G15_NUTRITION_CORPUS_FILE` is optional and adds approved source citations. If it is unset or unreadable, the backend logs `chat_corpus_unavailable` and replies without citations. Keep the key outside the repository and frontend. Without a key, the API returns `503 CHAT_UNAVAILABLE` for an owned conversation and `503 AI_UNAVAILABLE` for plan proposals, and other endpoints remain available. `GEMINI_FALLBACK_MODELS` lists comma-separated models tried after the primary one (default `gemini-3.6-flash,gemini-3.5-flash-lite`; set it empty to disable). Overloaded, rate-limited or invalid attempts move on to the next model within the request deadline, and logs show `ai_provider_attempt_failed` with only the model and status. A Free Tier key has small daily per-model quotas (on 2026-11-24, 20 requests per day for `gemini-3.5-flash`) and lower priority under load. Use a billing-enabled project for reliable staging tests.

Provide a UTF-8 JSON file readable by the backend. Its array entries contain `topics` (an array), `title`, `url` (absolute HTTPS), and `text` (the approved excerpt). Supported topic tags are `balanced-diet`, `protein`, `carbohydrates`, `fats`, `fiber`, `hydration`, `energy`, `body-metrics`, `dietary-preferences`, and `meal-planning`. The intended corpus must be reviewed by the project AI team before deployment. Serve only excerpts the team is allowed to use, and exclude personal and clinical records. The server searches the file by topic and forwards only the relevant excerpt text and its server-assigned ID to Gemini. Citations use the catalog metadata.

Chat context uses relevant fields from the caller's profile, latest weight, and active plan. Personal BMI and energy questions use the shared G12 calculations from `GET /api/v1/metrics`. Unavailable metrics are omitted from the provider request.

For preview verification, create the backend key in Google AI Studio under **API keys → Create API key**. In Railway's preview backend service, mount the approved corpus through **Volumes**, put the file in the mounted path, and set `GEMINI_API_KEY`, `G15_NUTRITION_CORPUS_FILE`, and optionally `GEMINI_MODEL` under **Variables**. Verify with a synthetic account and an educational message that matches one catalog topic. Check that the reply and its source are returned and visible after reloading the conversation history. Routine CI uses deterministic fakes and requires no Gemini key.

### Lab PDFs in chat (G26, G27)

A user attaches a lab report PDF to a chat message and sends both as `multipart/form-data` to `POST /api/v1/ai/conversations/:id/messages`. Nothing is generated before the message is sent. A worker thread reads the PDF in memory. It rebuilds table rows from text positions, normalises Turkish and English lab names, and recognises a catalog test only when a numeric result follows its label. For each recognised test it returns the value, unit, H/L flag and the lab's printed reference range. Express labels each result from that range only and passes the results to the chat reply for that turn. The reply follows the chat system prompt v3. It may suggest simple foods for low vitamin and mineral results and ends with a short "I'm not a doctor" disclaimer, which the server enforces. Neither the file nor the results are stored. Reading has a 15-second deadline.

PDF reading is enabled whenever `GEMINI_API_KEY` and the model settings are usable. Without them, or with `G26_PDF_INSIGHTS_ENABLED=false`, the server logs `pdf_insights_disabled` at startup. A message with a PDF then returns `503 PDF_INSIGHTS_UNAVAILABLE`, and the chat shows "PDF analysis is disabled on this server". `PDF_AI_ROW_MATCHING_ENABLED=true` also sends unrecognised numeric rows to Gemini, with personal rows dropped and every digit masked as `#`. It is off by default and needs the team approval recorded in the [AI contract](../docs/backend/AI_CONTRACT.md#transient-pdf-v2).

To verify on Railway staging:
1. Open the backend service, select **Variables**, and check that `GEMINI_API_KEY` is set and `G26_PDF_INSIGHTS_ENABLED` is unset or not `false`. Deploy.
2. Sign in with a synthetic account, open **AI Assistant** and attach a synthetic table PDF. You can generate one with `syntheticPdf({ pageItems: [tableItems([...])] })` from `test/helpers/pdf-fixture.js`.
3. Type a question and press Enter.
4. Check that the reply uses the results and ends with the disclaimer, and that only the text remains after a reload.

Routine CI uses deterministic provider stubs.

PDF.js loads the optional `@napi-rs/canvas` native addon only to polyfill rendering APIs. The worker blocks it with `module.registerHooks` because loading a native addon in every short-lived worker crashed the API process under concurrent uploads (exit code `0xC0000005`, reproduced on Windows with Node 24 and on the G26 worker). Text extraction does not need it.

## Test the API with isolated PostgreSQL

The [test database guide](../docs/testing/TEST_DATABASE.md) covers setup and cleanup for the real PostgreSQL suite. It exercises the migration ledger, schema and RLS, transaction rollback, readiness, and the account, profile, weight, and chat endpoints. To run chat alone after setup, use `node --test backend/integration-tests/chat.js` from the repository root with the same `TEST_DATABASE_URL`. See the [U4 HTTP contract](../docs/backend/API_CONTRACT.md#u4--ai-conversations-and-message-history).

# G06 Railway staging preview

Use the `staging` environment with two services sourced from `musainanc/Healthora`. The initial setup tracks `main`. Apply the settings to staging only.

The public demo frontend is `https://healthora.up.railway.app`. For this hostname, set `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=healthora.up.railway.app` on the frontend and `CORS_ALLOWED_ORIGINS=https://healthora.up.railway.app` on the backend. Add `healthora.up.railway.app` to the staging Firebase project's authorized domains for sign-in. See [G34](https://github.com/musainanc/Healthora/issues/66) for the team decision and [G35](https://github.com/musainanc/Healthora/issues/67) for live validation.

| Setting | Frontend `healthora-staging` | Backend `healthora-backend-staging` |
| --- | --- | --- |
| Root Directory | Repository root (leave blank) | Repository root (leave blank) |
| Build command | `npm run build` | `npm --prefix backend ci` |
| Start command | `npm run preview -- --host 0.0.0.0 --port "$PORT"` | See below |
| Railway healthcheck path | — | `/api/v1/health` |

Generate separate Railway domains and use each service's detected target port. Railway supplies `PORT`. On the frontend, set `__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` to the generated hostname and supply the six `VITE_FIREBASE_*` web settings if testing sign-in with a test account.

Set `VITE_API_BASE_URL` on the frontend service before `npm run build`. Use the staging backend HTTPS origin, `https://healthora-backend-staging-staging.up.railway.app`, without `/api/v1`. Vite embeds the value at build time.

Set `FIREBASE_PROJECT_ID` on the backend service to the Firebase Authentication project used by the staging frontend (`VITE_FIREBASE_PROJECT_ID`). The backend requires this value at startup. Leave `FIREBASE_AUTH_EMULATOR_HOST` unset on the deployed service.

On the backend, set `HOST=0.0.0.0`, `CORS_ALLOWED_ORIGINS` to the frontend HTTPS origin, and `DATABASE_URL` to the authorized development database connection string. Copy the Session pooler URI from Supabase and percent-encode reserved characters in the password once. Paste the Supabase CA certificate in `SUPABASE_CA_PEM` as multiline PEM. Keep TLS certificate verification enabled. Use this start command to give the existing backend configuration a certificate file on every deploy:

```sh
sh -c 'printf "%s\n" "$SUPABASE_CA_PEM" > /tmp/supabase-ca.pem && export PGSSL_CA_FILE=/tmp/supabase-ca.pem && exec npm --prefix backend start'
```

The repository-root build context keeps the authoritative `database/migrations/` files beside the backend. From the deployed backend service shell, check that the migration is readable without applying it:

```sh
test -r /app/database/migrations/001_v2_nine_table_schema.sql && printf 'Migration file readable\n'
```

Leave the Railway pre-deploy command empty for the existing Supabase schema. Obtain separate authorization before running migrations against a shared database.

## Read-only smoke checks

Run from the repository root with Node.js and the public staging backend origin:

```sh
node tests/railway-preview-smoke.js https://healthora-backend-staging-staging.up.railway.app
```

The script independently checks the HTTP status and JSON body for liveness and database readiness. It needs no credentials, reads no user data, and does not write to PostgreSQL. Run it after a staging deployment, outside routine local CI. Use only a development database with synthetic data for staging verification. A successful Railway healthcheck alone verifies Express startup.

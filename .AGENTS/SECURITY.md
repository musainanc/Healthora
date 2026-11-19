# Healthora Security Policy

Healthora processes sensitive health and wellness information. Treat all user profiles, weight logs, nutrition plans, check-ins, blood-test summaries, and AI conversations as private. Healthora provides educational wellness support, **not medical diagnosis or treatment**.

## Reporting a vulnerability

Do **not** disclose vulnerabilities, private user data, or credentials in public GitHub Issues, PRs, or chat transcripts. Contact a project maintainer privately through the team channel. If a database password, API key, or service credential is exposed, rotate it immediately and notify the backend leads.

## Mandatory safeguards

- **Authentication:** Use Firebase Authentication in the frontend and verify Firebase ID tokens with the Firebase Admin SDK on every protected Express endpoint under `backend/`.
- **Authorization:** Enforce resource ownership (`user_id = app_users.id`) in every backend repository/service query. Frontend checks are never sufficient.
- **Secrets & Certificates:** Keep Firebase Admin credentials, PostgreSQL passwords/URLs, Gemini API keys, and SSL CA certificates (`*.crt`) strictly server-side and excluded via `.gitignore`. Never expose secrets through Vite `VITE_*` variables.
- **Database & RLS:** Connect from `backend/` to Supabase PostgreSQL over TLS (`PGSSL_MODE=verify-full` with CA certificate) using parameterized SQL. Keep Supabase Data API / RLS locked down so browsers cannot query PostgreSQL directly.
- **Transient PDF Uploads:** Never persist blood-test PDFs to disk, PostgreSQL, or object storage. Process uploads strictly in memory, validate MIME type (`application/pdf`), magic bytes (`%PDF-`), and size limit, treat extracted text as untrusted data (prompt-injection defense), and discard buffers immediately after summarization.
- **AI Safety:** Send only minimal required context to the server-side LLM gateway; validate structured JSON output against `docs/backend/AI_CONTRACT.md`, enforce allergies and dietary restrictions, require explicit user approval before activating a 21-day meal plan, and never log raw sensitive prompts/responses.
- **Privacy & Compliance:** Use synthetic data in all tests and demos; support user account/data deletion flows and respect KVKK privacy principles.
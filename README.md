# Healthora

Healthora is a health and wellness web application built by **Group 5 for CMPE 331: Software Engineering Concepts**. It provides educational wellness guidance. Consult a qualified health professional for medical advice.

## What Healthora does

- Create an account, sign in, and complete a health profile in English or Turkish.
- View BMI, BMR, and energy estimates. Set a weight goal and record weight measurements to track progress.
- Generate or revise a 21-day meal plan, review the preview, then explicitly save and activate it.
- Browse the repeating plan calendar and check in to record whether you followed today's plan. Calendar dates and adherence use the `Europe/Istanbul` time zone.
- Chat with the wellness assistant and revisit conversation history. Attach a text-based lab PDF for an educational explanation that uses the lab's printed ranges. The backend processes the file in memory and discards it after the request.

## Architecture

| Layer | Implementation |
| --- | --- |
| Frontend | React and Vite, with an English and Turkish interface |
| API and identity | Express serves `/api/v1`, verifies Firebase ID tokens, and enforces record ownership |
| Persistence | PostgreSQL on Supabase with a nine-table application schema and versioned SQL migrations |
| AI | Server-side Gemini gateway with response validation and citations from an approved nutrition source catalog when configured |

The browser uses Firebase for sign-in and the Express API for application data. [API contract](docs/backend/API_CONTRACT.md) · [Data model](docs/backend/DATA_MODEL.md) · [AI contract](docs/backend/AI_CONTRACT.md) · [Architecture decisions](docs/backend/DECISIONS.md)

## Use the live website

Open **[https://healthora.up.railway.app](https://healthora.up.railway.app)** in a current desktop or mobile browser. No installation is needed.

## Run locally

Use Node.js 22.13 or newer, npm, Git, and a development Firebase project and PostgreSQL database. Use synthetic accounts and data for development. In Windows PowerShell, use `npm.cmd` if script execution blocks `npm`.

1. Clone the repository and install dependencies from the repository root.

   ```sh
   git clone https://github.com/musainanc/Healthora.git
   cd Healthora
   npm ci
   npm ci --prefix backend
   ```

2. Create `backend/.env` from [the backend template](backend/.env.example). Set `PORT=3000`, the development database connection, `FIREBASE_PROJECT_ID`, and `CORS_ALLOWED_ORIGINS=http://localhost:5173`. Follow the backend guide for database preparation, TLS, and optional Gemini configuration. Keep database credentials and `GEMINI_API_KEY` in the backend environment. For a fresh development database, apply the schema with `npm run migrate --prefix backend`. [Backend setup and migrations](backend/README.md)
3. Create `.env.local` in the repository root. Enable the **Email/Password** sign-in provider in the development Firebase project and use that same project's web app settings for these values.

   ```dotenv
   VITE_FIREBASE_API_KEY=
   VITE_FIREBASE_AUTH_DOMAIN=
   VITE_FIREBASE_PROJECT_ID=
   VITE_FIREBASE_STORAGE_BUCKET=
   VITE_FIREBASE_MESSAGING_SENDER_ID=
   VITE_FIREBASE_APP_ID=
   VITE_API_BASE_URL=http://127.0.0.1:3000
   ```

4. Run the backend and frontend in separate terminals from the repository root.

   ```sh
   npm run dev --prefix backend
   ```

   ```sh
   npm run dev
   ```

   Open the URL Vite prints, normally `http://localhost:5173`. If the frontend origin changes, update `CORS_ALLOWED_ORIGINS` to match. The public `GET /api/v1/health` endpoint checks API liveness. `GET /api/v1/ready` also checks the database connection.

## Tests and CI

Run these commands from the repository root.

| Scope | Command |
| --- | --- |
| Frontend tests | `npm test` |
| Frontend lint and build | `npm run lint` and `npm run build` |
| Backend tests | `npm test --prefix backend` |
| SQL integration | `npm run test:integration --prefix backend` after [isolated database setup](docs/testing/TEST_DATABASE.md) |
| Browser end-to-end | `npm run test:e2e` after [Playwright and test database setup](docs/testing/E2E.md) |

GitHub Actions runs application, PostgreSQL, browser, and quality checks. Routine tests use synthetic fixtures and stubbed AI responses. [Test plan](docs/testing/TEST_PLAN.md) · [GitHub Actions workflows](.github/workflows)

## Staging, releases, and contributions

Railway staging runs separate frontend and backend services. The staging guide covers service setup and smoke checks. Production releases follow the release checklist, which ties approval and verification to the same commit SHA. [Railway staging guide](docs/backend/G06_RAILWAY_PREVIEW.md) · [Release checklist](docs/testing/RELEASE_CHECKLIST.md)

Use the changelog to trace milestones back to merged PRs. The contribution guide defines semantic version tags for approved releases. The AI coding guidelines describe how to record AI contributions, human review, and verification evidence. [Changelog](CHANGELOG.md) · [Contribution guide](.AGENTS/CONTRIBUTING.md) · [AI coding guidelines](docs/AI_CODING_GUIDELINES.md)

## Documentation

[Scrum workflow and GitHub Projects](docs/diagrams/SCRUM.md) · [Bilingual sprint backlog](docs/diagrams/SCRUM_BACKLOG.md)

| Document | Purpose |
|---|---|
| [Project charter](docs/CHARTER.md) | Objectives, scope, team responsibilities and delivery constraints |
| [Requirement Specification Report](docs/diagrams/requirement_specification_report.md) | Requirements baseline, business rules, interfaces and acceptance expectations |
| [User stories](docs/diagrams/user_stories.md) | User needs and acceptance scenarios |
| [Requirement Analysis Report](docs/analysis/requirement_analysis_report.md) | Behavioral analysis, requirement traceability and data-model gaps |
| [Behavioral models](docs/analysis/behavior/README.md) | Activity flows for all ten use cases and supporting processes, plus context and Level 1 DFDs |
| [UI mockup](docs/analysis/UI%20mockup/index.html) | Interactive frontend design: calendar, meals, progress, blood results, assistant and plans |
| [Domain model](docs/analysis/data/domain-model.puml) and [E-R diagram](docs/analysis/data/er-diagram.puml) | Draft concepts and data relationships; see also [constraints and assumptions](docs/analysis/data/er-diagram-notes.md) |
| [Test specifications](docs/diagrams/test_specifications.md) | Planned functional and non-functional verification |
| [Software Testing Report](docs/tests/SOFTWARE_TESTING_REPORT.md) | Functional and non-functional test results, coverage and verification evidence |
| [Software Design Report](docs/design/software_design_report.md) and [design diagrams](docs/design/README.md) | Proposed component architecture, domain/service class models, sequences for all ten use cases and non-functional design decisions |

[Rendered project diagrams](docs/diagrams.md) include PNG previews and SVG images.

Use-case diagrams: [system overview](docs/diagrams/healthora-use-cases.puml) and [assistant detail](docs/diagrams/healthora-assistant-use-cases.puml). Project planning: [WBS](docs/diagrams/healthora-wbs.puml), [PERT](docs/diagrams/healthora-pert.puml) and [Gantt](docs/diagrams/healthora-gantt.puml).

The Markdown requirements report is the maintained baseline. PlantUML (`.puml`) files are editable diagram sources.

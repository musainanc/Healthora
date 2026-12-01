<div align="center">

<img src="public/healthora-icon.svg" alt="Healthora logo" width="88" height="88">

# Healthora

**Healthy habits, every day.**

Your personal nutrition companion: AI-crafted 21-day meal plans, daily check-ins,<br>
weight tracking and a wellness assistant that explains your lab results in plain language.

[![Live demo](https://img.shields.io/badge/Live_demo-healthora.up.railway.app-065f46?style=for-the-badge&logo=railway&logoColor=white)](https://healthora.up.railway.app)

![Version](https://img.shields.io/badge/version-1.0.0-0b7a5a)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Vite](https://img.shields.io/badge/Vite_8-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express_5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Firebase Auth](https://img.shields.io/badge/Firebase_Auth-DD2C00?logo=firebase&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini-8E75B2?logo=googlegemini&logoColor=white)
[![CI](https://github.com/musainanc/Healthora/actions/workflows/ci.yml/badge.svg)](https://github.com/musainanc/Healthora/actions/workflows/ci.yml)

<br>

<img src="docs/assets/screenshots/overview.png" alt="Healthora overview dashboard with daily calorie target, weight, BMI, BMR and today's meals" width="900">

</div>

<br>

Healthora is a health and wellness web application built by **Group 5 for CMPE 331: Software Engineering Concepts**. It turns your profile and goal into a concrete daily routine and keeps you on track, in **English or Turkish**.

> [!NOTE]
> Healthora provides educational wellness guidance, not medical diagnosis or treatment. Consult a qualified health professional for medical advice.

## ✨ Highlights

| | |
| --- | --- |
| 🥗 **21-day meal plans** | Generate a plan from your goal and calorie target, preview it, then approve it. It repeats in cycles until you change it. |
| 📅 **Plan calendar** | Every date maps to a plan day. Pick any day to see its meals, calories and macros. |
| ✅ **Daily check-ins** | Answer "Did you follow your plan today?" and watch your streak and adherence grow. |
| ⚖️ **Weight goal tracking** | Log measurements, follow the trend line toward your target and see your daily energy budget. |
| 🧮 **BMI, BMR & calories** | Instant body mass index, basal metabolic rate, maintenance and target calorie estimates. |
| 🤖 **AI wellness assistant** | Chat about nutrition, tailor your plan (vegan, vegetarian, exclusions) and get a lab PDF explained. |
| 🔒 **Privacy by design** | Lab PDFs are processed in memory and never stored. Every record is owner-checked on the server. |

## 📸 A quick tour

### Plan your month at a glance

Every calendar date maps to a day of your 21-day cycle. Select a day to see its meals, calories and macros side by side.

<img src="docs/assets/screenshots/calendar.png" alt="Calendar view mapping December dates to plan days with the selected day's meals" width="900">

### Create, review and activate plans

Name a plan and Healthora prepares it from your goal and calorie details. Nothing becomes active until you approve it, and earlier versions stay in your plan history.

<img src="docs/assets/screenshots/nutrition-plans.png" alt="Nutrition Plans page with the active plan card, create-plan form and plan list" width="900">

### Stay on track with your goal

Log your weight, check in for today and keep an eye on your daily energy target.

<img src="docs/assets/screenshots/my-goal.png" alt="My Goal page with current and target weight, daily check-in and daily energy summary" width="900">

### See your progress

Adherence across the 21-day cycle, your current streak and a weight trend toward your target.

<img src="docs/assets/screenshots/progress.png" alt="Plan adherence grid, streak, and weight history chart with measurements" width="900">

### Ask the wellness assistant

Chat about nutrition, ask for plan changes, and revisit past conversations. Attach a text-based lab PDF (up to 5 MB) for a plain-language summary that uses the lab's printed ranges plus related nutrition tips. The backend processes the file in memory and discards it after the request.

## 🚀 Try it

Open **[healthora.up.railway.app](https://healthora.up.railway.app)** in a current desktop or mobile browser. No installation is needed: create an account, complete your profile and generate your first plan.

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

## Run locally

Use Node.js 22.13 or newer, npm, Git, and a development Firebase project and PostgreSQL database. Use synthetic accounts and data for development. In Windows PowerShell, use `npm.cmd` if script execution blocks `npm`.

1. Clone the repository and install dependencies from the repository root.

   ```sh
   git clone https://github.com/musainanc/Healthora.git
   cd Healthora
   npm ci
   npm ci --prefix backend
   ```

   Run both `npm ci` commands again after pulling new commits. An outdated `node_modules` folder can stop the backend at startup with `ERR_MODULE_NOT_FOUND`.

2. Create `backend/.env` from [the backend template](backend/.env.example). Set `PORT=3000`, the development database connection, `FIREBASE_PROJECT_ID`, and `CORS_ALLOWED_ORIGINS=http://localhost:5173`. Follow the backend guide for database preparation, TLS, and optional Gemini configuration. Keep database credentials and `GEMINI_API_KEY` in the backend environment. For a fresh development database, apply the schema with `npm run migrate --prefix backend`. [Backend setup and migrations](backend/README.md)

   > [!IMPORTANT]
   > Set `GEMINI_API_KEY` to use the AI features. Without it, the app starts and sign-in, profile and weight tracking work, but plan generation returns `503 AI_UNAVAILABLE`, chat returns `503 CHAT_UNAVAILABLE` and lab PDF analysis returns `503 PDF_INSIGHTS_UNAVAILABLE`.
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

## 👥 Team

Built by **Group 5** for CMPE 331: Software Engineering Concepts.

| Member | Focus |
| --- | --- |
| Musa İnanç | Project management, architecture, AI and frontend integration |
| Saltuğ Şamcı | Frontend, requirements, BMI/BMR and calorie calculations |
| Hasan Gündüz | Backend and database, authentication bootstrap, meal plans and check-ins |
| Taha Ufkun Özer | Backend and AI gateway, profile and weights, CI and verification |
| İlayda Şen | Calendar and nutrition UI, functional and unit tests, performance |
| Ege Timor | Authentication frontend, security, SonarQube and penetration testing |

<div align="center">
<sub>🌿 Healthora · Healthy habits, every day.</sub>
</div>

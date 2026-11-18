# Healthora

Healthora is a health and wellness web application being developed by **Group 5 for CMPE 331: Software Engineering Concepts**. It brings together personal health metrics, weight goals and progress, meal and nutrition tracking, diet planning, blood-value tracking, and a contextual AI assistant. Its insights are educational and do not replace professional medical advice.

**Current stage:** requirements and analysis. This repository contains project documentation, models and test specifications; a standalone interactive design mockup is available under docs/analysis/UI mockup. Frontend implementation is also ongoing on `feat/Homepage-ui`; this checkout does not contain a complete integrated application. The data models are drafts, with remaining gaps documented in the analysis report.

## Run the frontend locally

1. Run `npm.cmd install`.
2. Copy `.env.example` to `.env.local` and fill in the Firebase web app configuration from Firebase Console > Project settings > General > Your apps. Ask the project owner for the existing project's configuration if needed.
3. Run `npm.cmd run dev` and open the URL printed in the terminal.

Restart the development server after changing `.env.local`. Login and registration require Firebase Authentication with the Email/Password provider enabled. Without configuration, the app displays setup instructions.

## English and Turkish interface

Use the **Türkçe / English** selector on the login, registration, setup or Dashboard screen. The app first uses a saved `healthora.language` preference, then the first supported browser language, and otherwise Turkish. Only this language preference is persisted by the localization layer; blocked browser storage does not prevent using the app. Switching language keeps the current session and form values.

Translations live in `src/services/translations.tr.js` and `src/services/translations.en.js`; initialization and locale selection are in `src/services/i18n.js`. For a new screen, add the same meaningful key to both resources, then use `const { t } = useTranslation()` and `t("section.key")` in the component. Use interpolation for dynamic sentences. Store translation keys for errors and statuses, not already translated strings. Format displayed numbers/dates with `getLocale(i18n.resolvedLanguage)` while retaining raw numbers, ISO data dates, physical units and the existing time zone.

Run `npm run test:i18n`, `npm run lint` and `npm run build` to check the translation resources and implementation. Localization covers the existing React app, including placeholders and accessible labels; independent mockups under `docs/analysis/UI mockup` and project documents are outside this change. The future assistant should receive the selected `tr`/`en` response language through its agreed integration contract; no assistant or backend endpoint is implemented here.

## Planned technology

React frontend, Node.js/Express REST API, PostgreSQL and Firebase Authentication, with an LLM service and retrieval-augmented generation (RAG) for personalized wellness assistance.

## Documentation

[Scrum workflow and GitHub Projects](docs/diagrams/SCRUM.md) · [Bilingual sprint backlog](docs/diagrams/SCRUM_BACKLOG.md)

| Document | Purpose |
|---|---|
| [Project charter](docs/CHARTER.md) | Objectives, scope, team responsibilities and delivery constraints |
| [Requirement Specification Report](docs/diagrams/requirement_specification_report.md) | Requirements baseline, business rules, interfaces and acceptance expectations |
| [User stories](docs/diagrams/user_stories.md) | User needs and acceptance scenarios |
| [Requirement Analysis Report](docs/analysis/requirement_analysis_report.md) | Behavioral analysis, requirement traceability and data-model gaps |
| [Behavioral models](docs/analysis/behavior/README.md) | Activity flows for all ten use cases and supporting processes, plus context and Level 1 DFDs |
| [UI mockup](docs/analysis/UI%20mockup/index.html) and [design handoff](docs/analysis/UI%20mockup/README.md) | Interactive frontend design: calendar, meals, progress, blood results, assistant and plans |
| [Domain model](docs/analysis/data/domain-model.puml) and [E-R diagram](docs/analysis/data/er-diagram.puml) | Draft concepts and data relationships; see also [constraints and assumptions](docs/analysis/data/er-diagram-notes.md) |
| [Test specifications](docs/diagrams/test_specifications.md) | Planned functional and non-functional verification |
| [Software Design Report](docs/design/software_design_report.md) and [design diagrams](docs/design/README.md) | Proposed component architecture, domain/service class models, sequences for all ten use cases and non-functional design decisions |

[Rendered project diagrams](docs/diagrams.md) include PNG previews and SVG images.

Use-case diagrams: [system overview](docs/diagrams/healthora-use-cases.puml) and [assistant detail](docs/diagrams/healthora-assistant-use-cases.puml). Project planning: [WBS](docs/diagrams/healthora-wbs.puml), [PERT](docs/diagrams/healthora-pert.puml) and [Gantt](docs/diagrams/healthora-gantt.puml).

The Markdown requirements report is the maintained baseline. PlantUML (`.puml`) files are editable diagram sources.

# Healthora

Healthora is a health and wellness web application being developed by **Group 5 for CMPE 331: Software Engineering Concepts**. It brings together personal health metrics, weight goals and progress, meal and nutrition tracking, diet planning, blood-value tracking, and a contextual AI assistant. Its insights are educational and do not replace professional medical advice.

**Current stage:** requirements and analysis. This repository contains project documentation, models and test specifications; a standalone interactive design mockup is available under docs/analysis/UI mockup. Frontend implementation is also ongoing on `feat/Homepage-ui`; this checkout does not contain a complete integrated application. The data models are drafts, with remaining gaps documented in the analysis report.

## Planned technology

React frontend, Node.js/Express REST API, PostgreSQL and Firebase Authentication, with an LLM service and retrieval-augmented generation (RAG) for personalized wellness assistance.

## Documentation

| Document | Purpose |
|---|---|
| [Project charter](docs/CHARTER.md) | Objectives, scope, team responsibilities and delivery constraints |
| [Requirement Specification Report](docs/requirement_specification_report.md) | Requirements baseline, business rules, interfaces and acceptance expectations |
| [User stories](docs/user_stories.md) | User needs and acceptance scenarios |
| [Requirement Analysis Report](docs/analysis/requirement_analysis_report.md) | Behavioral analysis, requirement traceability and data-model gaps |
| [Behavioral models](docs/analysis/behavior/README.md) | Activity flows for all ten use cases and supporting processes, plus context and Level 1 DFDs |
| [UI mockup](docs/analysis/UI%20mockup/index.html) and [design handoff](docs/analysis/UI%20mockup/README.md) | Interactive frontend design: calendar, meals, progress, blood results, assistant and plans |
| [Domain model](docs/analysis/data/domain-model.puml) and [E-R diagram](docs/analysis/data/er-diagram.puml) | Draft concepts and data relationships; see also [constraints and assumptions](docs/analysis/data/er-diagram-notes.md) |
| [Test specifications](docs/test_specifications.md) | Planned functional and non-functional verification |
| [Software Design Report](docs/design/software_design_report.md) and [design diagrams](docs/design/README.md) | Proposed component architecture, domain/service class models, sequences for all ten use cases and non-functional design decisions |

[Rendered project diagrams](docs/diagrams.md) include PNG previews and SVG images.

Use-case diagrams: [system overview](docs/healthora-use-cases.puml) and [assistant detail](docs/healthora-assistant-use-cases.puml). Project planning: [WBS](docs/healthora-wbs.puml), [PERT](docs/healthora-pert.puml) and [Gantt](docs/healthora-gantt.puml).

The Markdown requirements report is the maintained baseline. PlantUML (`.puml`) files are editable diagram sources.

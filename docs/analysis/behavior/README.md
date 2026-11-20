# Healthora Revision 2 behavioral models

The nine use-case activity models follow the Revision 2 stories and requirements. BP-10 documents internal ingestion of approved knowledge into the external AI/RAG retrieval index. [User stories](../../diagrams/user_stories.md) · [Use-case diagram](../../diagrams/healthora-use-cases.puml) · [Requirement specification Version 2.0](../../diagrams/requirement_specification_report.md)

Each protected flow uses UC-01 to verify the Firebase ID token, resolve the caller and enforce ownership. The API uses `401 Unauthorized` for a missing, invalid or expired token and `404 Not Found` for an absent or foreign-owned resource. A failed aggregate write rolls back and returns an error.

## Activity models and verification

| Model | Process | User story | Requirements | Verification |
| --- | --- | --- | --- | --- |
| [UC-01](uc-01-authentication.puml) | Account & Authentication | US-01 | FR-01–03 | FT-01; NFT-02 |
| [UC-02](uc-02-profile.puml) | Health Profile | US-02 | FR-04–05, FR-32 | FT-02 |
| [UC-03](uc-03-metrics.puml) | Metabolic Metrics | US-03 | FR-06–08, FR-12 | FT-03 |
| [UC-04](uc-04-weight-goal.puml) | Weight Goal | US-04 | FR-09–10, FR-32 | FT-04 |
| [UC-05](uc-05-progress.puml) | Weight History, Daily Adherence Check-in & Dynamic Streak | US-05 | FR-10–13 | FT-05 |
| [UC-06](uc-06-diet-plan.puml) | 21-Day Cyclic Diet Plan Generation & Management | US-06 | FR-08, FR-14–15, FR-17–18 | FT-06 |
| [UC-07](uc-07-calendar.puml) | Cyclic Diet Calendar | US-07 | FR-16–18 | FT-07 |
| [UC-08](uc-08-blood-pdf-insight.puml) | Transient Blood-Test PDF Interpretation | US-08 | FR-19–22, FR-24, FR-26, FR-28–29 | FT-08; NFT-02–04 |
| [UC-09](uc-09-assistant.puml) | Conversational Wellness & Nutrition Assistant | US-09 | FR-23–29 | FT-09; NFT-02/04 |
| [BP-10](bp-10-knowledge-ingestion.puml) | Approved Knowledge Ingestion | — | FR-25, FR-29 | ARC-06; NFR-09 |

## Data-flow diagrams

The [DFD source and store mapping](dfd.md) describe the context and Level 1 flows. [Context SVG](dfd-context.svg) · [Context PNG](dfd-context.png) · [Level 1 SVG](dfd-level-1.svg) · [Level 1 PNG](dfd-level-1.png)

Edit the Mermaid blocks in `dfd.md` and run `python docs/analysis/behavior/render_dfd.py` from the repository root to regenerate both DFD PlantUML sources. Use local PlantUML to regenerate both preview formats for the activity diagrams and DFDs.

```sh
java -jar <plantuml.jar> -charset UTF-8 -tpng docs/analysis/behavior/*.puml
java -jar <plantuml.jar> -charset UTF-8 -tsvg docs/analysis/behavior/*.puml
```

## Activity diagram previews

### UC-01 — Account & Authentication

![UC-01 Account & Authentication](uc-01-authentication.png)

[SVG](uc-01-authentication.svg) · [PlantUML source](uc-01-authentication.puml)

### UC-02 — Health Profile

![UC-02 Health Profile](uc-02-profile.png)

[SVG](uc-02-profile.svg) · [PlantUML source](uc-02-profile.puml)

### UC-03 — Metabolic Metrics

![UC-03 Metabolic Metrics](uc-03-metrics.png)

[SVG](uc-03-metrics.svg) · [PlantUML source](uc-03-metrics.puml)

### UC-04 — Weight Goal

![UC-04 Weight Goal](uc-04-weight-goal.png)

[SVG](uc-04-weight-goal.svg) · [PlantUML source](uc-04-weight-goal.puml)

### UC-05 — Weight History, Daily Adherence Check-in & Dynamic Streak

![UC-05 Weight History, Daily Adherence Check-in & Dynamic Streak](uc-05-progress.png)

[SVG](uc-05-progress.svg) · [PlantUML source](uc-05-progress.puml)

### UC-06 — 21-Day Cyclic Diet Plan Generation & Management

![UC-06 21-Day Cyclic Diet Plan Generation & Management](uc-06-diet-plan.png)

[SVG](uc-06-diet-plan.svg) · [PlantUML source](uc-06-diet-plan.puml)

### UC-07 — Cyclic Diet Calendar

![UC-07 Cyclic Diet Calendar](uc-07-calendar.png)

[SVG](uc-07-calendar.svg) · [PlantUML source](uc-07-calendar.puml)

### UC-08 — Transient Blood-Test PDF Interpretation

![UC-08 Transient Blood-Test PDF Interpretation](uc-08-blood-pdf-insight.png)

[SVG](uc-08-blood-pdf-insight.svg) · [PlantUML source](uc-08-blood-pdf-insight.puml)

### UC-09 — Conversational Wellness & Nutrition Assistant

![UC-09 Conversational Wellness & Nutrition Assistant](uc-09-assistant.png)

[SVG](uc-09-assistant.svg) · [PlantUML source](uc-09-assistant.puml)

### BP-10 — Approved Knowledge Ingestion

![BP-10 Approved Knowledge Ingestion](bp-10-knowledge-ingestion.png)

[SVG](bp-10-knowledge-ingestion.svg) · [PlantUML source](bp-10-knowledge-ingestion.puml)

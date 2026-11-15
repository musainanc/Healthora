# Healthora behavioral models

The behavioral set includes [context and Level 1 data-flow diagrams](dfd.md) in addition to activity models. View the DFD [context SVG](dfd-context.svg) and [Level 1 SVG](dfd-level-1.svg), or their PNG equivalents. The DFD explains data movement across external entities, five processes and five logical stores.

The PlantUML activity diagrams describe execution processes, including decisions, user actions, backend processing and failure outcomes. UC-01-UC-10 retain the existing use-case identifiers. BP-11 and BP-12 cover supporting requirements without inventing new numbered use cases. See the [Requirement Analysis Report](../requirement_analysis_report.md) for interpretation, data-model gaps and verification obligations.

Protected diagrams begin with a shared token/scope guard. Record ownership is also required when records are resolved; caller-supplied user IDs never establish ownership. Activity actions that persist data are successful-path actions: any repository failure ends with an error, no success confirmation and no partial aggregate write. This common convention avoids repeating the same database-error branch on every diagram.

| Model | Process | Requirements | Verification |
|---|---|---|---|
| [UC-01](uc-01-authentication.puml) | Register and authenticate | FR-01-03 | FT-01; NFT-02 |
| [UC-02](uc-02-profile.puml) | Manage health profile | FR-04-05, FR-32 | FT-02 |
| [UC-03](uc-03-metrics.puml) | View metabolic metrics | FR-06-08, FR-10 | FT-03 |
| [UC-04](uc-04-weight-goal.puml) | Set weight goal | FR-08-10, FR-32 | FT-04 |
| [UC-05](uc-05-progress.puml) | Track progress and streaks | FR-11-13 | FT-05 |
| [UC-06](uc-06-meals.puml) | Log and maintain meals | FR-13-15, FR-18, FR-32 | FT-06 |
| [UC-07](uc-07-calendar.puml) | Review calendar history | FR-16 | FT-07 |
| [UC-08](uc-08-blood-values.puml) | Record blood values | FR-19-21 | FT-08 |
| [UC-09](uc-09-blood-insight.puml) | Explain a blood result | FR-22, FR-28-29 | FT-09; NFT-02/04 |
| [UC-10](uc-10-assistant.puml) | Ask the assistant | FR-23-29 | FT-10; NFT-02/04 |
| [BP-11](bp-11-diet-plan.puml) | Generate and save diet plan | FR-17, FR-27-30 | Derived plan acceptance |
| [BP-12](bp-12-knowledge-ingestion.puml) | Ingest approved knowledge | FR-25, FR-29 | Derived retrieval acceptance |

## Reading and rendering

Open any `.puml` with a PlantUML-compatible viewer, or render locally with `java -jar <plantuml.jar> -tsvg docs/analysis/behavior/*.puml` once Java and PlantUML are installed. Editable sources and locally rendered PNG/SVG images are included. The previews below display the activity diagrams without a PlantUML extension. Do not send private health records to public renderers.

A model describes expected behavior, not implemented or executed functionality. Policy-dependent actions use the specification's configured rules; unresolved decisions are listed in the analysis report. BP-12 is an internal pipeline, not an administrator-facing product module. Database and external-service error handling must be verified during implementation.

PlantUML action labels begin with `:` and end with `;`. For a multiline label, place the terminating semicolon on its final line; otherwise the continuation text can be interpreted as an invalid command. All 12 activity models are rendered locally as PNG and SVG using PlantUML 1.2026.2. Regenerate both formats with the command above, using `-tpng` for PNG.

## DFD maintenance

Edit the Mermaid blocks in dfd.md, run python docs/analysis/behavior/render_dfd.py, then render the generated dfd-context.puml and dfd-level-1.puml with local PlantUML (-tsvg and -tpng). Both DFDs have been rendered locally. The activity models retain their UC/BP identifiers; the DFD uses separate process numbers 0 and 1.0–5.0. Logical stores include proposed data missing from the draft schema.

## Activity diagram previews

### bp-11-diet-plan

![bp-11-diet-plan](bp-11-diet-plan.png)

[SVG](bp-11-diet-plan.svg) | [PlantUML source](bp-11-diet-plan.puml)

### bp-12-knowledge-ingestion

![bp-12-knowledge-ingestion](bp-12-knowledge-ingestion.png)

[SVG](bp-12-knowledge-ingestion.svg) | [PlantUML source](bp-12-knowledge-ingestion.puml)

### uc-01-authentication

![uc-01-authentication](uc-01-authentication.png)

[SVG](uc-01-authentication.svg) | [PlantUML source](uc-01-authentication.puml)

### uc-02-profile

![uc-02-profile](uc-02-profile.png)

[SVG](uc-02-profile.svg) | [PlantUML source](uc-02-profile.puml)

### uc-03-metrics

![uc-03-metrics](uc-03-metrics.png)

[SVG](uc-03-metrics.svg) | [PlantUML source](uc-03-metrics.puml)

### uc-04-weight-goal

![uc-04-weight-goal](uc-04-weight-goal.png)

[SVG](uc-04-weight-goal.svg) | [PlantUML source](uc-04-weight-goal.puml)

### uc-05-progress

![uc-05-progress](uc-05-progress.png)

[SVG](uc-05-progress.svg) | [PlantUML source](uc-05-progress.puml)

### uc-06-meals

![uc-06-meals](uc-06-meals.png)

[SVG](uc-06-meals.svg) | [PlantUML source](uc-06-meals.puml)

### uc-07-calendar

![uc-07-calendar](uc-07-calendar.png)

[SVG](uc-07-calendar.svg) | [PlantUML source](uc-07-calendar.puml)

### uc-08-blood-values

![uc-08-blood-values](uc-08-blood-values.png)

[SVG](uc-08-blood-values.svg) | [PlantUML source](uc-08-blood-values.puml)

### uc-09-blood-insight

![uc-09-blood-insight](uc-09-blood-insight.png)

[SVG](uc-09-blood-insight.svg) | [PlantUML source](uc-09-blood-insight.puml)

### uc-10-assistant

![uc-10-assistant](uc-10-assistant.png)

[SVG](uc-10-assistant.svg) | [PlantUML source](uc-10-assistant.puml)

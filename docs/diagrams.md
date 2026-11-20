# Project diagrams

Use-case and project-planning diagrams are available as PNG previews, scalable SVG images and editable PlantUML sources.

## System use cases

![System use cases](diagrams/healthora-use-cases.png)

[SVG](diagrams/healthora-use-cases.svg) | [PlantUML source](diagrams/healthora-use-cases.puml)

## Assistant and blood insight use cases

![Assistant and blood insight use cases](diagrams/healthora-assistant-use-cases.png)

[SVG](diagrams/healthora-assistant-use-cases.svg) | [PlantUML source](diagrams/healthora-assistant-use-cases.puml)

## Work breakdown structure

![Work breakdown structure](diagrams/healthora-wbs.png)

[SVG](diagrams/healthora-wbs.svg) | [PlantUML source](diagrams/healthora-wbs.puml)

## PERT dependency network

![PERT dependency network](diagrams/healthora-pert.png)

[SVG](diagrams/healthora-pert.svg) | [PlantUML source](diagrams/healthora-pert.puml)

## Gantt schedule

![Gantt schedule](diagrams/healthora-gantt.png)

[SVG](diagrams/healthora-gantt.svg) | [PlantUML source](diagrams/healthora-gantt.puml)

## Local rendering

Render with Java and PlantUML 1.2026.2 from the repository root. Smetana supplies the layout without requiring Graphviz.

```powershell
java -DPLANTUML_LIMIT_SIZE=16384 -jar <plantuml.jar> -charset UTF-8 -Playout=smetana -tsvg "docs/diagrams/*.puml"
java -jar <plantuml.jar> -charset UTF-8 -Playout=smetana -tpng "docs/diagrams/*.puml"
```

# Project diagrams

Use-case and project-planning diagrams are available as PNG previews, scalable SVG images and editable PlantUML sources.

## System use cases

![System use cases](healthora-use-cases.png)

[SVG](healthora-use-cases.svg) | [PlantUML source](healthora-use-cases.puml)

## Assistant and blood insight use cases

![Assistant and blood insight use cases](healthora-assistant-use-cases.png)

[SVG](healthora-assistant-use-cases.svg) | [PlantUML source](healthora-assistant-use-cases.puml)

## Work breakdown structure

![Work breakdown structure](healthora-wbs.png)

[SVG](healthora-wbs.svg) | [PlantUML source](healthora-wbs.puml)

## PERT dependency network

![PERT dependency network](healthora-pert.png)

[SVG](healthora-pert.svg) | [PlantUML source](healthora-pert.puml)

## Gantt schedule

![Gantt schedule](healthora-gantt.png)

[SVG](healthora-gantt.svg) | [PlantUML source](healthora-gantt.puml)

## Local rendering

Render with Java and PlantUML 1.2026.2 from the repository root. Smetana supplies the layout without requiring Graphviz.

```powershell
java -DPLANTUML_LIMIT_SIZE=16384 -jar <plantuml.jar> -charset UTF-8 -Playout=smetana -tsvg "docs/*.puml"
java -jar <plantuml.jar> -charset UTF-8 -Playout=smetana -tpng "docs/*.puml"
```

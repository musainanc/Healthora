"""Generate the PlantUML DFDs from the constrained Mermaid blocks in dfd.md."""

import re
from pathlib import Path
from textwrap import wrap

ROOT = Path(__file__).resolve().parent
BLOCK = re.compile(r"^```mermaid\n(.*?)^```$", re.MULTILINE | re.DOTALL)
EDGE = re.compile(r"(\w+) -->\|([^|]+)\| (\w+)")
NODE_SHAPES = (
    (re.compile(r"(\w+)\(\[(.+)\]\)"), "usecase"),
    (re.compile(r"(\w+)\[\((.+)\)\]"), "database"),
    (re.compile(r"(\w+)\[(.+)\]"), "rectangle"),
)
DIRECTIONS = {"flowchart LR": "left to right direction", "flowchart TB": "top to bottom direction"}
STYLE = [
    "skinparam backgroundColor #FFFFFF",
    "skinparam shadowing false",
    "skinparam defaultFontName Segoe UI",
    "skinparam defaultFontSize 14",
    "skinparam ArrowColor #42645A",
    "skinparam nodesep 65",
    "skinparam ranksep 100",
]


def render(name, block):
    """Translate each Mermaid declaration while preserving its shape and label."""
    direction, *statements = block.strip().splitlines()
    if direction not in DIRECTIONS:
        raise ValueError(f"Unsupported Mermaid direction: {direction}")

    lines = ["@startuml", DIRECTIONS[direction], *STYLE, f"title Healthora Revision 2 DFD · {name}"]
    edge_count = 0
    for statement in statements:
        statement = statement.strip()
        if not statement:
            continue

        edge = EDGE.fullmatch(statement)
        if edge:
            source, label, destination = edge.groups()
            wrapped = "\\n".join(wrap(label, width=42, break_long_words=False, break_on_hyphens=False))
            lines.append(f"{source} --> {destination} : {wrapped}")
            edge_count += 1
            continue

        for pattern, shape in NODE_SHAPES:
            node = pattern.fullmatch(statement)
            if node:
                identifier, label = node.groups()
                if shape != "rectangle":
                    prefix, separator, description = label.partition(" · ")
                    if separator:
                        label = prefix + "\\n" + "\\n".join(wrap(description, width=32, break_on_hyphens=False))
                lines.append(f'{shape} "{label}" as {identifier}')
                break
        else:
            raise ValueError(f"Unsupported Mermaid statement: {statement}")

    lines += [
        "legend bottom",
        "Rectangle: external entity | Oval: process | Cylinder: logical data store",
        "D1-D4 group PostgreSQL tables. D5 is the external AI retrieval index.",
        "endlegend",
        "@enduml",
    ]
    return "\n".join(lines) + "\n", edge_count


def main():
    blocks = BLOCK.findall((ROOT / "dfd.md").read_text(encoding="utf-8"))
    if len(blocks) != 2:
        raise ValueError("Expected exactly two Mermaid DFD blocks in dfd.md")

    for name, block in zip(("context", "level-1"), blocks):
        diagram, edge_count = render(name, block)
        filename = f"dfd-{name}.puml"
        (ROOT / filename).write_text(diagram, encoding="utf-8", newline="\n")
        print(f"{filename}: {edge_count} labeled data flows")


if __name__ == "__main__":
    main()

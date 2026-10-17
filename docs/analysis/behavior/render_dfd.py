"""Generate matching PlantUML sources from the maintained Mermaid DFD blocks.

Run from any directory with Python; render the resulting .puml files using PlantUML.
Only the small, intentionally constrained DFD notation in dfd.md is supported.
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
blocks = re.findall(r'```mermaid\n(.*?)```', (ROOT / 'dfd.md').read_text(encoding='utf-8'), re.S)
assert len(blocks) == 2
for name, block in zip(('context', 'level-1'), blocks):
    lines = ['@startuml', 'left to right direction', 'skinparam backgroundColor #FFFFFF',
             'skinparam shadowing false', 'skinparam defaultFontName Segoe UI',
             'skinparam defaultFontSize 14', 'skinparam ArrowColor #42645A',
             'skinparam nodesep 65', 'skinparam ranksep 100',
             f'title Healthora DFD · {name}']
    for raw in block.splitlines()[1:]:
        raw = raw.strip()
        if not raw:
            continue
        edge = re.fullmatch(r'(\w+) -->\|(.+?)\| (\w+)', raw)
        if edge:
            source, label, dest = edge.groups()
            words, wrapped, current = label.split(), [], ''
            for word in words:
                if len(current) + len(word) > 36:
                    wrapped.append(current)
                    current = word
                else:
                    current = (current + ' ' + word).strip()
            if current:
                wrapped.append(current)
            label = '\\n'.join(wrapped)
            lines.append(f'{source} --> {dest} : {label}')
            continue
        node = re.fullmatch(r'(\w+)(\(\[.+\]\)|\[.+\])', raw)
        assert node, raw
        ident, token = node.groups()
        if token.startswith('(['):
            label, shape = token[2:-2], 'usecase'
        elif token.startswith('[('):
            label, shape = token[2:-2], 'database'
        else:
            label, shape = token[1:-1], 'rectangle'
        label = label.replace(' · ', '\\n').replace(' and ', ' and\\n')
        lines.append(f'{shape} "{label}" as {ident}')
    lines += ['legend bottom', 'Rectangle: external entity | Oval: process | Cylinder: logical data store',
              'Arrow labels describe data. Proposed stores do not assert implemented tables.', 'endlegend', '@enduml']
    (ROOT / f'dfd-{name}.puml').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(f'dfd-{name}.puml: {sum(" --> " in l for l in lines)} labeled data flows')

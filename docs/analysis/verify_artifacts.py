"""Check local analysis/documentation links and unexpected control characters."""
from pathlib import Path
from urllib.parse import unquote
import re

root = Path(__file__).resolve().parents[2]
paths = [
    root / 'README.md',
    root / 'docs/analysis/requirement_analysis_report.md',
    root / 'docs/diagrams/requirement_specification_report.md',
    root / 'docs/diagrams/user_stories.md',
    root / 'docs/diagrams/test_specifications.md',
    root / 'docs/analysis/behavior/README.md',
    root / 'docs/analysis/behavior/dfd.md',
]
mockup_handoff = root / 'docs/analysis/UI mockup/README.md'
if mockup_handoff.exists():
    paths.append(mockup_handoff)

for p in paths:
    text = p.read_text(encoding='utf-8')
    assert not any(ord(c) < 32 and c not in '\n\r\t' for c in text), p
    for target in re.findall(r'\]\(([^)]+)\)', text):
        if target.startswith(('http:', 'https:', '#', 'mailto:')):
            continue
        dest = p.parent / unquote(target.split('#')[0])
        assert dest.exists(), f'{p}: broken link {target}'
    print(f'OK: {p.relative_to(root)}')

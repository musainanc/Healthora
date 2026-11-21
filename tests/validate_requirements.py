"""Validate cross-document requirements consistency without an application runtime."""

import re
from datetime import date
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parent.parent
diagrams = root / 'docs/diagrams'
report = (diagrams / 'requirement_specification_report.md').read_text(encoding='utf-8')
tests = (root / 'tests/acceptance/functional.scenarios.js').read_text(encoding='utf-8')
spec = (diagrams / 'test_specifications.md').read_text(encoding='utf-8')
stories = (diagrams / 'user_stories.md').read_text(encoding='utf-8')
pert = (diagrams / 'healthora-pert.puml').read_text(encoding='utf-8')
gantt = (diagrams / 'healthora-gantt.puml').read_text(encoding='utf-8')
wbs = (diagrams / 'healthora-wbs.puml').read_text(encoding='utf-8')


def identifiers(prefix, count):
    return [f'{prefix}-{index:02}' for index in range(1, count + 1)]


for prefix, count in [('FR', 34), ('NFR', 9), ('ARC', 7), ('BR', 12)]:
    ids = re.findall(r'^\| (' + prefix + r'-\d{2}) \|', report, re.M)
    assert ids == identifiers(prefix, count), (prefix, ids)

test_pattern = r"^\s*test\('(FT-\d{2}): ([^']+)'"
spec_pattern = r'^### (FT-\d{2}): (.+) \((US-\d{2}) / (UC-\d{2})\)$'
story_cases = re.findall(r'^### (US-\d{2}): (.+)$', stories, re.M)
use_cases = re.findall(r'^\| (UC-\d{2}) — ([^|]+) \((US-\d{2})\) \|', report, re.M)
fixture_cases = re.findall(test_pattern, tests, re.M)
spec_cases = re.findall(spec_pattern, spec, re.M)
assert [case for case, _ in story_cases] == identifiers('US', 9), story_cases
assert [case for case, _, _ in use_cases] == identifiers('UC', 9), use_cases
assert [case for case, _ in fixture_cases] == identifiers('FT', 9), fixture_cases
assert [case for case, _, _, _ in spec_cases] == identifiers('FT', 9), spec_cases
assert re.findall(r'^### (NFT-\d{2}):', spec, re.M) == identifiers('NFT', 4)

expected_titles = [title for _, title in story_cases]
assert [title for _, title in fixture_cases] == expected_titles, fixture_cases
assert [title for _, title, _, _ in spec_cases] == expected_titles, spec_cases
assert [title for _, title, _ in use_cases] == expected_titles, use_cases
assert [story for _, _, story in use_cases] == identifiers('US', 9), use_cases
traceability = list(zip(identifiers('FT', 9), identifiers('US', 9), identifiers('UC', 9)))
assert [(ft, story, use_case) for ft, _, story, use_case in spec_cases] == traceability, spec_cases
report_mapping = re.findall(r'^\| (FT-\d{2}) / (US-\d{2}) / (UC-\d{2}) ', report, re.M)
assert report_mapping == traceability, report_mapping

for source in (report, spec):
    for link in re.findall(r'\]\(([^)]+)\)', source):
        target = urlsplit(link)
        if not target.scheme and not target.netloc and target.path:
            assert (diagrams / unquote(target.path)).is_file(), link

def validate_roadmap():
    foundation = {'H1', 'U1'}
    task_ids = foundation | {f'G{i:02}' for i in range(1, 37)} | {f'T{i:02}' for i in range(1, 11)}
    task_id = r'(?:H1|U1|[GT]\d{2})'
    phases = [
        'H1 U1',
        'G01 G02 G06 G07 T01 T02 T03 T04 T05',
        'G03 G04 G05 G08 G09 G10 G11 G12 G13 G14 G15 G16 T06',
        'G17 G18 G19 G20 G21',
        'G22 G23 G24 G25 G26 G27 G28 T07 T08',
        'G29 G30 G31 G32 G33 T09',
        'T10 G34 G35 G36',
    ]
    sections = re.split(r'^\*\*> (?:Completed Foundation|Phase \d+ — [^\n]+)$', wbs, flags=re.M)[1:]
    assert [re.findall(rf'^\*\*\*> ({task_id}) — ', section, re.M)
            for section in sections] == [phase.split() for phase in phases]
    owners = dict(re.findall(rf'^\*\*\*> ({task_id}) — .+\\n([^\n]+)$', wbs, re.M))
    assert set(owners) == task_ids

    starts = {}
    ends = {}
    gantt_rows = re.findall(
        rf'^\[({task_id}) .+ - (.+)\] as \[\1\] (starts|happens) '
        r'(\d{4}-\d{2}-\d{2})(?: and ends (\d{4}-\d{2}-\d{2}))?$',
        gantt, re.M,
    )
    assert len(gantt_rows) == len(task_ids)
    for task, owner, kind, first, last in gantt_rows:
        assert owner == owners[task], (task, owner, owners[task])
        starts[task], ends[task] = date.fromisoformat(first), date.fromisoformat(last or first)
        assert (kind == 'happens') == (task in foundation | {'G35', 'G36'}), task
        assert starts[task] <= ends[task], task
    assert set(starts) == task_ids
    assert 'Project starts 2026-10-08' in gantt
    assert ends['G36'] == max(ends.values()) == date(2026, 11, 30)
    assert '[Final codebase deadline - 23:59] happens 2026-11-30' in gantt
    assert f'as [GATE] happens {ends["T10"]}' in gantt

    nodes = re.findall(rf'^rectangle "({task_id}) (.+)" as \1( #FFE0E0)?$', pert, re.M)
    assert len(nodes) == len(task_ids) and {task for task, _, _ in nodes} == task_ids
    duration = {task: (ends[task] - starts[task]).days + 1 for task in task_ids}
    for task, label, _ in nodes:
        _, owner, timing = label.rsplit(r'\n', 2)
        assert owner == owners[task], (task, owner, owners[task])
        if task in foundation:
            duration[task] = 0
            assert timing == 'Completed baseline', task
        else:
            days = 'day' if duration[task] == 1 else 'days'
            assert timing == f'{duration[task]} planned {days}', task

    pert_links = re.findall(rf'^({task_id}) (-->|-\[#C62828,bold\]->) ({task_id})$', pert, re.M)
    edges = {(source, target) for source, _, target in pert_links}
    gantt_edges = set(re.findall(rf'^\[({task_id})\] -> \[({task_id})\]$', gantt, re.M))
    required = {
        'H1': 'G01', 'U1': 'G01', 'G01': 'G02 T01', 'G02': 'G03',
        'G03': 'G08 G09 G10', 'T01': 'T02', 'T02': 'T03 T04 T05',
        'G11': 'T06', 'G23': 'G24', 'G24': 'G25 T08',
        'G29': 'G31 G32 G33', 'G30': 'G31 G32 G33',
        'G31': 'T10', 'G32': 'T10', 'G33': 'T10',
        'T10': 'G34', 'G34': 'G35', 'G35': 'G36',
    }
    required_edges = {(source, target) for source, targets in required.items() for target in targets.split()}
    assert required_edges <= gantt_edges <= edges
    assert {source for source, _ in edges} == task_ids - {'G36'}
    assert {target for _, target in edges} == task_ids - foundation
    for source, target in edges:
        assert ends[source] < starts[target], (source, target)

    # The date check establishes a topological order for the finish-to-start network.
    finish = {}
    longest_predecessors = {}
    for task in sorted(task_ids, key=starts.get):
        parents = {source for source, target in edges if target == task}
        longest = max((finish[parent] for parent in parents), default=0)
        longest_predecessors[task] = {parent for parent in parents if finish[parent] == longest}
        finish[task] = longest + duration[task]

    critical_tasks = set()
    critical_edges = set()
    pending = ['G36']
    while pending:
        task = pending.pop()
        if task not in critical_tasks:
            critical_tasks.add(task)
            critical_edges.update((parent, task) for parent in longest_predecessors[task])
            pending.extend(longest_predecessors[task])
    assert critical_edges == {(source, target) for source, style, target in pert_links if style != '-->'}
    assert critical_tasks == {task for task, _, color in nodes if color}
    assert critical_edges <= gantt_edges
    assert critical_tasks == set(re.findall(rf'^\[({task_id})\] is colored in MistyRose/FireBrick$', gantt, re.M))
    assert f'critical paths total {finish["G36"]} calendar days' in pert


validate_roadmap()

for file in diagrams.glob('*.puml'):
    text=file.read_text(encoding='utf-8')
    assert text.count('@start')==text.count('@end')==1,file

overview = (diagrams / 'healthora-use-cases.puml').read_text(encoding='utf-8')
assistant = (diagrams / 'healthora-assistant-use-cases.puml').read_text(encoding='utf-8')
use_case_pattern = r'^\s*usecase "(UC-\d{2})\b'
assert re.findall(use_case_pattern, overview, re.M) == identifiers('UC', 9)
assert re.findall(use_case_pattern, assistant, re.M) == ['UC-08', 'UC-09']

prefix_match = re.search(r'The Express API is mounted under `(/api/v\d+)`', report)
assert prefix_match and prefix_match[1] == '/api/v1', 'Missing Revision 2 REST namespace'
prefix = prefix_match[1] + '/'
route_pattern = r'/api/[a-zA-Z0-9:/_-]+'
fixture_routes = set(re.findall(route_pattern, tests))
documented_routes = set(re.findall(r'^\| `(' + route_pattern + r')` \|', spec, re.M))
assert fixture_routes and fixture_routes == documented_routes, (fixture_routes ^ documented_routes)
assert all(route.startswith(prefix) for route in fixture_routes), fixture_routes

for fixture in (
    'moderately_active',
    'cycle_21',
    'Europe/Istanbul',
    '2001-11-19',
    '24.69',
    '1805',
    'unanswered',
    'ft-06-save-01',
    '2026-10-22',
    '409',
    'disclaimer',
    '502',
    '504',
):
    assert all(re.search(r'\b' + re.escape(fixture) + r'\b', source) for source in (tests, spec)), fixture

assert 'external hosted LLM API provider' in report
assert 'G15 — U5 Chat AI adapter and AI/RAG' in wbs
assert not re.search(r'\b(?:Gemma|Qwen)\b', report + wbs, re.I)
print('PASS: Revision 2 identifiers, traceability, local links, 46-task roadmap phases and ownership, '
      'schedule, dependencies, critical path, use-case diagrams, canonical fixtures and REST routes.')
print('Application acceptance and PlantUML rendering require separate execution.')

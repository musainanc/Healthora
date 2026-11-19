"""Validate cross-document requirements consistency without an application runtime."""

import re
from datetime import date
from math import isclose
from pathlib import Path
from urllib.parse import unquote, urlsplit

root = Path(__file__).resolve().parent.parent
diagrams = root / 'docs/diagrams'
report = (diagrams / 'requirement_specification_report.md').read_text(encoding='utf-8')
tests = (root / 'tests/functional.test.js').read_text(encoding='utf-8')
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

rows = re.findall(r'^\| ([A-Z]) \| [^\n]+? \| (2026-\d{2}-\d{2}) \| (2026-\d{2}-\d{2}) \| (\d+) \| ([^\n]+?) \|$',report,re.M)
assert len(rows)==19
schedule={t:(date.fromisoformat(a),date.fromisoformat(b),int(d),[] if pred=='—' else pred.split(', ')) for t,a,b,d,pred in rows}
edges=set(re.findall(r'^([A-Z]) (?:-\[[^\]]+\]->|-->) ([A-Z])(?:\s|$)',pert,re.M))
gedges=set(re.findall(r'^\[([A-Z])\] -> \[([A-Z])\]$',gantt,re.M))
expected={(p,t) for t,(_,_,_,pred) in schedule.items() for p in pred}
assert edges==gedges==expected,(edges^expected,gedges^expected)
estimates={}
for t,o,m,p,te,var in re.findall(r'^\| ([A-Z]) \| (\d+) \| (\d+) \| (\d+) \| ([\d.]+) \| ([\d.]+) \|$',report,re.M):
    o,m,p=int(o),int(m),int(p)
    e=(o+4*m+p)/6; v=((p-o)/6)**2
    assert abs(float(te)-e)<.005 and abs(float(var)-v)<.00005
    assert f'O/M/P={o}/{m}/{p} days | te={e:.2f}' in pert
    estimates[t]=(e,v)
assert set(estimates)==set(schedule)
finish={}
for t,(start,end,m,pred) in schedule.items():
    assert (end-start).days+1==m
    assert all(schedule[p][1]<start for p in pred)
    finish[t]=max([finish[p] for p in pred] or [0])+estimates[t][0]
assert isclose(finish['Z'],54.5)
path='A B C D E F G H I J K P Z'.split()
assert isclose(sum(estimates[t][1] for t in path),5.194444444444445)
for i in range(1,7):
    assert f'WP-{i:02}' in report and f'WP-{i:02}' in wbs and f'WP-{i:02}' in gantt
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
assert 'Integrate external hosted LLM API endpoint and chat API' in wbs
assert not re.search(r'\b(?:Gemma|Qwen)\b', report + wbs, re.I)
print('PASS: Revision 2 identifiers, traceability, local links, schedule and dependency graphs, '
      'PERT arithmetic, work packages, use-case diagrams, canonical fixtures and REST routes.')
print('Application acceptance and PlantUML rendering require separate execution.')

"""Validate cross-document requirements consistency without an application runtime."""
from pathlib import Path
import re
from datetime import date
from math import isclose
from urllib.parse import unquote

root = Path(__file__).resolve().parent.parent
diagrams = root/'docs/diagrams'
report = (diagrams/'requirement_specification_report.md').read_text(encoding='utf-8')
tests = (root/'tests/functional.test.js').read_text(encoding='utf-8')
spec = (diagrams/'test_specifications.md').read_text(encoding='utf-8')
stories = (diagrams/'user_stories.md').read_text(encoding='utf-8')
pert = (diagrams/'healthora-pert.puml').read_text(encoding='utf-8')
gantt = (diagrams/'healthora-gantt.puml').read_text(encoding='utf-8')
wbs = (diagrams/'healthora-wbs.puml').read_text(encoding='utf-8')

for prefix, count in [('FR',34),('NFR',9),('ARC',7),('BR',11)]:
    ids = re.findall(r'^\| ('+prefix+r'-\d{2}) \|',report,re.M)
    assert ids == [f'{prefix}-{i:02}' for i in range(1,count+1)], (prefix,ids)
for text, pattern, prefix in [(tests,r"test\('(FT-\d{2}):",'FT'),(spec,r'^### (FT-\d{2}):','FT'),(stories,r'^### (US-\d{2}):','US'),(report,r'^\| (UC-\d{2}) —','UC')]:
    assert re.findall(pattern,text,re.M) == [f'{prefix}-{i:02}' for i in range(1,11)]
for link in re.findall(r'\]\(([^)]+)\)', report):
    if not link.startswith('http'):
        assert (diagrams/unquote(link)).exists(),link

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
overview=(diagrams/'healthora-use-cases.puml').read_text(encoding='utf-8')
assert re.findall(r'usecase "(UC-\d{2}) ',overview)==[f'UC-{i:02}' for i in range(1,11)]
for route in re.findall(r"(?:post|put)\('([^']+)'", tests):
    assert route in report,route
for fixture in ['moderately_active','weight_loss_mild','Oatmeal & Milk','remainingCalories','2026-10-01']:
    assert fixture in tests and fixture in spec,fixture
assert 'dummy' not in tests
print('PASS: identifiers, local links, 19 task durations, dependency graphs, PERT arithmetic, six charter work packages, use-case IDs and canonical fixture/route checks.')
print('Not executed: application acceptance tests or PlantUML rendering (no backend/Jest/PlantUML runtime in this workspace).')

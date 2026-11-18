/* Artifact and cross-model regression checks; not application acceptance tests. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=__dirname;
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const sources=['arch','class','sequence'].flatMap(d=>fs.readdirSync(path.join(root,d)).filter(f=>f.endsWith('.puml')).map(f=>d+'/'+f));
assert.equal(sources.length,10);
for(const f of sources){
 const t=read(f);
 assert.equal((t.match(/^@startuml\s*$/gm)||[]).length,1,f);
 assert.equal((t.match(/^@enduml\s*$/gm)||[]).length,1,f);
 for(const ext of ['svg','png']) {
  const rendered=path.join(root,f.replace('.puml','.'+ext));
  assert(fs.existsSync(rendered),`Missing ${rendered}`);
  assert(fs.statSync(rendered).mtimeMs>=fs.statSync(path.join(root,f)).mtimeMs,`Stale ${rendered}`);
  if(ext==='svg') {const svg=fs.readFileSync(rendered,'utf8');assert(svg.includes('<svg'),f);assert(!svg.includes('Syntax Error?'),f);}
  else assert.equal(fs.readFileSync(rendered).subarray(0,8).toString('hex'),'89504e470d0a1a0a',f);
 }
}
for(const name of ['README.md','software_design_report.md']) for(const m of read(name).matchAll(/\]\(([^)]+)\)/g)){
 if(!/^(https?:|#)/.test(m[1])) assert(fs.existsSync(path.resolve(root,m[1].split('#')[0])),`${name}: ${m[1]}`);
}
const arch=read('arch/components.puml'),classes=read('class/services.puml');
// Every application dependency in the class model must appear in architecture.
for(const m of classes.matchAll(/^(\w+) --> (\w+)/gm)) assert(arch.includes(`${m[1]} --> ${m[2]}`),`Architecture missing ${m[0]}`);
const seq=sources.filter(f=>f.startsWith('sequence')).map(f=>read(f)).join('\n');
for(let i=1;i<=10;i++)assert(seq.includes(`UC-${String(i).padStart(2,'0')}`));
for(const term of ['signOut()','editMeal','deleteMeal','micronutrientSummary','history(Principal','generateOnRequest','saveCompletePlan','listOwned','publishApproved','POST /api/auth/register'])assert(seq.includes(term),`Missing flow ${term}`);
for(const f of sources.filter(f=>f.startsWith('sequence'))){
 const t=read(f),aliases={};
 for(const m of t.matchAll(/^participant (?:"([^"]+)"|(\w+))(?: as (\w+))?/gm))aliases[m[3]||m[2]]=m[1]||m[2];
 for(const m of t.matchAll(/^(\w+) -> (\w+)\s*:/gm)){
  assert(!(m[1]==='API'&&m[2]==='Repo'),`${f}: controller bypasses service`);
  const from=aliases[m[1]], target=aliases[m[2]];
  if(from && target && from!==target && !/React|Firebase/.test(from)) {
   const portTarget=target==='PostgresRepository'?'IUserRepository':target;
   assert(classes.includes(from+' --> '+portTarget),f+': undeclared dependency '+from+' -> '+portTarget);
  }
  if(target&&/Service$/.test(target))assert(classes.includes(`class ${target}`),`${f}: unknown service ${target}`);
 }
}
for(const f of sources)assert(read('software_design_report.md').includes(`](${f.replace('.puml','.png')})`),`Report missing preview ${f}`);
console.log('PASS: 10 rendered diagrams, links, dependency parity, controller boundaries and required flows.');

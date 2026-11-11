/* Structural documentation verification; does not parse/render PlantUML. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = __dirname;
const sources = ['arch', 'class', 'sequence'].flatMap(dir =>
  fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith('.puml')).map(f => path.join(dir, f)));
assert.equal(sources.length, 8, 'Expected architecture, two class and five sequence sources');
for (const source of sources) {
  const text = fs.readFileSync(path.join(root, source), 'utf8');
  assert.equal((text.match(/^@startuml\s*$/gm) || []).length, 1, source);
  assert.equal((text.match(/^@enduml\s*$/gm) || []).length, 1, source);
  assert(!/[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text), source);
}
for (const name of ['README.md', 'software_design_report.md']) {
  const text = fs.readFileSync(path.join(root, name), 'utf8');
  for (const match of text.matchAll(/\]\(([^)]+)\)/g)) {
    const target = match[1];
    if (/^(https?:|#|mailto:)/.test(target)) continue;
    assert(fs.existsSync(path.resolve(root, decodeURIComponent(target.split('#')[0]))), `${name}: ${target}`);
  }
}
const sequenceText = sources.filter(f => f.startsWith('sequence')).map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
for (let i = 1; i <= 10; i++) assert(sequenceText.includes(`UC-${String(i).padStart(2, '0')}`), `Missing UC-${i}`);
console.log(`PASS: ${sources.length} diagram sources, local design links, UC-01-10 labels (100% structural coverage).`);

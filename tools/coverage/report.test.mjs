import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const reporter = fileURLToPath(new URL('./report.mjs', import.meta.url));
const reports = new URL('./reports/', import.meta.url);
const readReport = (name) => readFileSync(new URL(name, reports), 'utf8');

test('rejects a missing or abbreviated checkout revision', () => {
  for (const args of [[], ['abc123']]) {
    const result = spawnSync(process.execPath, [reporter, ...args], { encoding: 'utf8' });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Expected a full Git commit SHA/);
  }
});

test('rejects execution without an absolute npm entry point', () => {
  const revision = process.argv[2] ?? '';
  const env = { ...process.env };
  delete env.npm_execpath;
  const result = spawnSync(process.execPath, [reporter, revision], { env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Run the coverage report through npm/);
});

test('writes both application coverage reports and records the supplied revision', () => {
  const revision = process.argv[2] ?? '';
  execFileSync(process.execPath, [reporter, revision], { stdio: 'inherit' });

  assert.equal(readReport('revision.txt').trim(), revision);
  for (const [suite, source] of [['frontend', 'src/'], ['backend', 'backend/src/']]) {
    const sourceFiles = [...readReport(`${suite}/lcov.info`).matchAll(/^SF:(.+)$/gm)];
    assert.ok(sourceFiles.length > 0, `Missing ${suite} coverage sources`);
    assert.ok(sourceFiles.every(([, path]) => path.replaceAll('\\', '/').startsWith(source)));
    const { total } = JSON.parse(readReport(`${suite}/coverage-summary.json`));
    assert.ok(total.lines.covered > 0, `No ${suite} source lines were exercised`);
  }

  const calendar = readReport('frontend/lcov.info').split('end_of_record')
    .find((record) => /^SF:src[\\/]components[\\/]DashboardCalendar\.jsx$/m.test(record));
  assert.ok(calendar, 'Missing calendar component coverage');
  const source = readFileSync(new URL('../../src/components/DashboardCalendar.jsx', import.meta.url), 'utf8');
  const lines = source.split('\n');
  for (const marker of ['throw new Error("Invalid calendar response")', 'setRequest({ range, attempt, failed: true })']) {
    const line = lines.findIndex((text) => text.includes(marker)) + 1;
    assert.ok(line > 0, `Missing calendar source marker: ${marker}`);
    assert.match(calendar, new RegExp(`^DA:${line},[1-9][0-9]*$`, 'm'), `Missing executed JSX line ${line}`);
  }
});

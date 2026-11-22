import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const c8 = fileURLToPath(new URL('./node_modules/c8/bin/c8.js', import.meta.url));
const revision = process.argv[2] ?? '';
const npm = process.env.npm_execpath ?? '';
const revisionFile = new URL('./reports/revision.txt', import.meta.url);

assert.match(revision, /^[0-9a-f]{40}$/i, 'Expected a full Git commit SHA');
assert.ok(isAbsolute(npm), 'Run the coverage report through npm');
rmSync(revisionFile, { force: true });

for (const [name, source, suite] of [
  ['frontend', 'src', ['test']],
  ['backend', 'backend/src', ['--prefix', 'backend', 'test']],
]) {
  const reports = `tools/coverage/reports/${name}`;
  rmSync(new URL(`./reports/${name}/`, import.meta.url), { recursive: true, force: true });
  // Track V8's source maps and include application files never loaded by the tests.
  execFileSync(process.execPath, [
    c8, '--all', '--src', source, '--include', `${source}/**`, '--exclude', '**/*.test.*',
    '--exclude-after-remap', '--extension', '.js', '--extension', '.jsx',
    '--reporter', 'text', '--reporter', 'lcovonly', '--reporter', 'json-summary',
    '--reports-dir', reports, process.execPath, npm, ...suite,
  ], { cwd: root, stdio: 'inherit' });

  const lcov = readFileSync(new URL(`./reports/${name}/lcov.info`, import.meta.url), 'utf8');
  assert.match(lcov, /^SF:/m, `Missing ${name} coverage`);
}

writeFileSync(revisionFile, `${revision}\n`);

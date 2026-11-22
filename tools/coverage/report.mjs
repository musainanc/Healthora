import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const c8 = fileURLToPath(new URL('./node_modules/c8/bin/c8.js', import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

for (const [name, source, suite] of [
  ['frontend', 'src', ['test']],
  ['backend', 'backend/src', ['--prefix', 'backend', 'test']],
]) {
  const reports = `tools/coverage/reports/${name}`;
  // Track V8's source maps and include application files never loaded by the tests.
  execFileSync(process.execPath, [
    c8, '--all', '--src', source, '--include', `${source}/**`, '--exclude', '**/*.test.*',
    '--exclude-after-remap', '--extension', '.js', '--extension', '.jsx',
    '--reporter', 'text', '--reporter', 'lcovonly', '--reporter', 'json-summary',
    '--reports-dir', reports, npm, ...suite,
  ], { cwd: root, stdio: 'inherit' });

  const lcov = readFileSync(new URL(`./reports/${name}/lcov.info`, import.meta.url), 'utf8');
  assert.match(lcov, /^SF:/m, `Missing ${name} coverage`);
}

const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
writeFileSync(new URL('./reports/revision.txt', import.meta.url), `${revision}\n`);

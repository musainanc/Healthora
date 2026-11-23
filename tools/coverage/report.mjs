import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import coverage from 'istanbul-lib-coverage';
import report from 'istanbul-lib-report';
import reports from 'istanbul-reports';

const root = fileURLToPath(new URL('../../', import.meta.url));
const c8 = fileURLToPath(new URL('./node_modules/c8/bin/c8.js', import.meta.url));
const revision = process.argv[2] ?? '';
const npm = process.env.npm_execpath ?? '';
const revisionFile = new URL('./reports/revision.txt', import.meta.url);

assert.match(revision, /^[0-9a-f]{40}$/i, 'Expected a full Git commit SHA');
assert.ok(isAbsolute(npm), 'Run the coverage report through npm');
rmSync(revisionFile, { force: true });

function run(args) {
  execFileSync(process.execPath, args, { cwd: root, stdio: 'inherit' });
}

function runNodeCoverage(source, output, options, suite) {
  run([
    c8, '--src', source, '--include', `${source}/**`, '--exclude', '**/*.test.*',
    '--exclude-after-remap', '--extension', '.js', '--extension', '.jsx',
    '--reports-dir', output, ...options, process.execPath, npm, ...suite,
  ]);
}

const frontend = fileURLToPath(new URL('./reports/frontend/', import.meta.url));
const backend = fileURLToPath(new URL('./reports/backend/', import.meta.url));
rmSync(frontend, { recursive: true, force: true });
rmSync(backend, { recursive: true, force: true });

const intermediate = mkdtempSync(join(tmpdir(), 'healthora-coverage-'));
try {
  const components = join(intermediate, 'vitest');
  // Vitest can remap its Vite-transformed modules to original JSX locations.
  run([
    npm, 'run', 'test:auth', '--', '--coverage.enabled', '--coverage.provider=v8',
    '--coverage.include=src/**/*.{js,jsx}', '--coverage.exclude=src/**/*.test.*',
    '--coverage.reporter=json', `--coverage.reportsDirectory=${components}`,
  ]);

  const combined = coverage.createCoverageMap(
    JSON.parse(readFileSync(join(components, 'coverage-final.json'), 'utf8')),
  );
  for (const suite of ['test:dashboard', 'test:i18n']) {
    const output = join(intermediate, suite.replace(':', '-'));
    runNodeCoverage('src', output, ['--reporter', 'json'], ['run', suite]);
    const nodeCoverage = coverage.createCoverageMap(
      JSON.parse(readFileSync(join(output, 'coverage-final.json'), 'utf8')),
    );
    // c8 reports Vite SSR offsets for JSX loaded by the Node navigation tests.
    // Keep Vitest's original-source coverage as the JSX record in the merged report.
    nodeCoverage.filter((file) => !file.endsWith('.jsx'));
    combined.merge(nodeCoverage);
  }

  const context = report.createContext({ dir: frontend, coverageMap: combined });
  for (const format of ['text', 'lcovonly', 'json-summary']) {
    reports.create(format, { projectRoot: root }).execute(context);
  }
} finally {
  rmSync(intermediate, { recursive: true, force: true });
}

runNodeCoverage('backend/src', backend, [
  '--all', '--reporter', 'text', '--reporter', 'lcovonly', '--reporter', 'json-summary',
], ['--prefix', 'backend', 'test']);

for (const [suite, output] of [['frontend', frontend], ['backend', backend]]) {
  assert.match(readFileSync(join(output, 'lcov.info'), 'utf8'), /^SF:/m, `Missing ${suite} coverage`);
}
writeFileSync(revisionFile, `${revision}\n`);

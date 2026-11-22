import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import pg from 'pg';
import { localTestConnectionString, markPreparedTestDatabase } from './test-database.js';

const compatSql = new URL('../../integration-tests/supabase-compat.sql', import.meta.url);
const migrationRunner = fileURLToPath(new URL('../../src/db/migrate.js', import.meta.url));
const execute = promisify(execFile);

async function prepareDatabase() {
  const database = new URL(localTestConnectionString(process.env.TEST_DATABASE_URL));
  assert.ok(database.password, 'Set an explicit password for the disposable test database.');
  const client = new pg.Client({
    connectionString: database.href,
    ssl: false,
    options: '-c search_path=pg_catalog,public',
    connectionTimeoutMillis: 3000,
  });

  try {
    await client.connect();
    const { rows: [{ name, fresh }] } = await client.query(`
      SELECT current_database() AS name, NOT EXISTS (
        SELECT FROM pg_catalog.pg_class AS relation
        JOIN pg_catalog.pg_namespace AS namespace ON namespace.oid = relation.relnamespace
        WHERE namespace.nspname = 'public' AND relation.relkind IN ('r', 'p', 'v', 'm', 'f')
      ) AND to_regnamespace('auth') IS NULL AND to_regnamespace('healthora_internal') IS NULL AS fresh
    `);
    assert.ok(fresh, 'Integration setup requires a fresh, disposable PostgreSQL database.');
    await client.query(await readFile(compatSql, 'utf8'));
    await applyMigrations(database.href);
    await markPreparedTestDatabase(client, name);
  } finally {
    await client.end();
  }
}

async function applyMigrations(connectionString) {
  const temporary = await mkdtemp(join(tmpdir(), 'healthora-sql-'));
  try {
    const { stdout } = await execute(process.execPath, [migrationRunner], {
      env: {
        DATABASE_URL: connectionString,
        HEALTHORA_ENV_FILE: join(temporary, 'unused.env'),
        PGSSL_MODE: 'disable',
        SystemRoot: process.env.SystemRoot,
      },
    });
    process.stdout.write(stdout);
  } finally {
    await rmdir(temporary);
  }
}

prepareDatabase().catch((error) => {
  const setupMessage = error instanceof assert.AssertionError
    ? error.message
    : 'Could not prepare the disposable PostgreSQL database. Check its connection, roles, and migration output.';
  console.error(setupMessage);
  if (error.stderr) process.stderr.write(error.stderr);
  process.exitCode = 1;
});

import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { ConfigurationError, loadConfig } from '../config/env.js';
import { createPool } from './pool.js';

const migrationDirectory = new URL('../../../database/migrations/', import.meta.url);
const baselineMigration = '001_v2_nine_table_schema.sql';
const revisionTwoTables = [
  'app_users', 'user_profiles', 'weight_measurements', 'nutrition_plans',
  'plan_days', 'plan_meals', 'plan_check_ins', 'ai_conversations', 'ai_messages',
];

class MigrationError extends Error {}

async function readMigrations() {
  const entries = await readdir(migrationDirectory, { withFileTypes: true });
  const names = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();
  if (!names.length) throw new MigrationError('No SQL migrations found in database/migrations/.');

  return Promise.all(names.map(async (name) => {
    if (!/^[\w-]+\.sql$/.test(name)) throw new MigrationError('Invalid SQL migration filename.');
    const sql = (await readFile(new URL(name, migrationDirectory), 'utf8')).replace(/\r\n/g, '\n');
    return { name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
  }));
}

async function verifyBaseline(client) {
  const { rows: [result] } = await client.query(
    `SELECT
       (SELECT count(*) FROM pg_catalog.pg_class AS c
        WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
          AND c.relrowsecurity AND c.relname = ANY($1::name[])) = cardinality($1) AS tables_match,
       pg_catalog.to_regclass('public.idx_one_active_plan_per_user') IS NOT NULL AS active_index,
       pg_catalog.to_regclass('public.idx_weight_measurements_latest') IS NOT NULL AS weight_index,
       EXISTS (
         SELECT FROM pg_catalog.pg_constraint
         WHERE conrelid = pg_catalog.to_regclass('public.plan_check_ins')
           AND confrelid = pg_catalog.to_regclass('public.nutrition_plans')
           AND conname = 'plan_check_ins_plan_id_user_id_fkey'
           AND contype = 'f' AND confdeltype = 'r' AND convalidated
       ) AS ownership_fk`,
    [revisionTwoTables],
  );
  if (!Object.values(result).every(Boolean)) {
    throw new MigrationError('Baseline refused. The existing database is missing required Healthora v2 schema objects.');
  }
}

async function runMigrations(client, migrations, baseline) {
  await client.query('BEGIN');
  try {
    // One transaction-scoped lock serializes migration runs, including initialization.
    await client.query('SELECT pg_catalog.pg_advisory_xact_lock(331, 1)');
    await client.query('CREATE SCHEMA IF NOT EXISTS healthora_internal');
    await client.query(`
      CREATE TABLE IF NOT EXISTS healthora_internal.schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    const { rows } = await client.query('SELECT filename, checksum FROM healthora_internal.schema_migrations');
    const applied = new Map(rows.map(({ filename, checksum }) => [filename, checksum]));
    const local = new Map(migrations.map(({ name, checksum }) => [name, checksum]));
    for (const [name, checksum] of applied) {
      if (local.get(name) !== checksum) {
        throw new MigrationError('An applied migration is missing locally or its checksum has changed.');
      }
    }
    const pending = migrations.slice(applied.size);
    if (migrations.slice(0, applied.size).some(({ name }) => !applied.has(name))) {
      throw new MigrationError('An unapplied migration precedes an applied migration.');
    }
    if (baseline && migrations[0].name !== baselineMigration) {
      throw new MigrationError('Baseline requires the original Healthora v2 migration as the first file.');
    }

    const selected = baseline ? pending.filter(({ name }) => name === baselineMigration) : pending;
    if (baseline && selected.length) await verifyBaseline(client);

    for (const { name, sql, checksum } of selected) {
      if (!baseline) {
        try {
          await client.query(sql);
        } catch (error) {
          const code = /^[0-9A-Z]{5}$/.test(error?.code ?? '') ? ' (SQLSTATE ' + error.code + ')' : '';
          throw new MigrationError('Migration failed: ' + name + code + '. All changes in this run were rolled back.');
        }
      }
      await client.query(
        'INSERT INTO healthora_internal.schema_migrations (filename, checksum) VALUES ($1, $2)',
        [name, checksum],
      );
    }
    await client.query('COMMIT');
    return selected.map(({ name }) => name);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main(args) {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--baseline')) {
    throw new MigrationError('Usage: npm run migrate [-- --baseline]');
  }

  const config = loadConfig({ server: false });
  const migrations = await readMigrations();
  const baseline = args[0] === '--baseline';
  const pool = createPool(config.database);
  try {
    const client = await pool.connect();
    try {
      const names = await runMigrations(client, migrations, baseline);
      for (const name of names) console.info((baseline ? 'Baselined: ' : 'Applied: ') + name);
      if (!names.length) console.info(baseline ? 'Baseline already recorded.' : 'No pending migrations.');
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof MigrationError || error instanceof ConfigurationError
    ? error.message
    : 'Migration could not complete. Check database connectivity and migration permissions.');
  process.exitCode = 1;
});

import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import pg from 'pg';
import { localTestConnectionString } from '../../integration-tests/local-database.js';
import { insertAccount, insertSavedPlan, planRequest, planStart, seedFixtureAccounts } from '../helpers/sql-fixtures.js';
import { assertPreparedTestDatabase } from '../helpers/test-database.js';

const pool = new pg.Pool({ connectionString: localTestConnectionString(process.env.TEST_DATABASE_URL), ssl: false });
after(() => pool.end());

const tables = [
  'ai_conversations', 'ai_messages', 'app_users', 'nutrition_plans', 'plan_check_ins',
  'plan_days', 'plan_meals', 'user_profiles', 'weight_measurements',
];

async function inRolledBackTransaction(run) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await run(client);
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }
}

test('the fixture preflight rejects a migrated database without the test-only marker', async () => {
  await inRolledBackTransaction(async (client) => {
    const { rows: [{ name, migrated }] } = await client.query(`
      SELECT current_database() AS name, to_regclass('healthora_internal.schema_migrations') IS NOT NULL AS migrated
    `);
    assert.equal(migrated, true);
    // Change the marker only in this transaction. Other suites still see the committed value.
    await client.query(`COMMENT ON DATABASE ${pg.escapeIdentifier(name)} IS NULL`);
    await assert.rejects(assertPreparedTestDatabase(client), /require a disposable database prepared by test:integration:setup/);
  });
});

test('the migration ledger matches the source checksums and all nine tables enforce RLS', async () => {
  const directory = new URL('../../../database/migrations/', import.meta.url);
  const filenames = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map(({ name }) => name).sort();
  assert.ok(filenames.includes('001_v2_nine_table_schema.sql'));
  const expectedLedger = await Promise.all(filenames.map(async (filename) => {
    const sql = await readFile(new URL(filename, directory), 'utf8');
    const checksum = createHash('sha256').update(sql.replace(/\r\n/g, '\n')).digest('hex');
    return { filename, checksum };
  }));
  const ledger = await pool.query('SELECT filename, checksum FROM healthora_internal.schema_migrations ORDER BY filename');
  assert.deepEqual(ledger.rows, expectedLedger);

  const catalog = await pool.query(`
    SELECT relname AS name, relrowsecurity AS rls, has_table_privilege('anon', oid, 'SELECT') AS anonymous_read
    FROM pg_catalog.pg_class
    WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
    ORDER BY relname
  `);
  assert.deepEqual(catalog.rows.map(({ name }) => name), tables);
  for (const { name, rls, anonymous_read: anonymousRead } of catalog.rows) {
    assert.equal(rls, true, `${name} must have RLS enabled`);
    assert.equal(anonymousRead, false, `${name} must deny anonymous reads`);
  }
});

test('authenticated SQL reads see the correct user, plan, check-in and message rows for both identities', async () => {
  await inRolledBackTransaction(async (client) => {
    const { alice, bob } = await seedFixtureAccounts(client);
    await client.query('SET LOCAL ROLE authenticated');
    for (const account of [alice, bob]) {
      await client.query("SELECT set_config('request.jwt.claims', $1, true)", [JSON.stringify({
        sub: account.uid,
        aud: 'healthora-test',
        iss: 'https://securetoken.google.com/healthora-test',
      })]);
      for (const table of tables) {
        const column = table === 'user_profiles' ? 'user_id' : 'id';
        const { rows } = await client.query(`SELECT ${column} AS id FROM public.${table}`);
        assert.deepEqual(rows.map(({ id }) => id).sort(), account.rows[table].toSorted(), `${account.uid} in ${table}`);
      }
    }
    await assert.rejects(client.query('UPDATE public.user_profiles SET height_cm = 175 WHERE user_id = $1', [bob.userId]), {
      code: '42501',
    });
  });
});

async function expectConstraint(client, sql, values, code, constraint) {
  await client.query('SAVEPOINT expected_violation');
  try {
    await assert.rejects(client.query(sql, values), { code, constraint });
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT expected_violation');
    await client.query('RELEASE SAVEPOINT expected_violation');
  }
}

test('real constraints reject duplicate accounts and plans and enforce check-in ownership', async () => {
  await inRolledBackTransaction(async (client) => {
    const { alice, bob } = await seedFixtureAccounts(client);
    await client.query('SET LOCAL ROLE service_role');
    await expectConstraint(client, 'INSERT INTO public.app_users (firebase_uid) VALUES ($1)',
      [alice.uid], '23505', 'app_users_firebase_uid_key');
    await expectConstraint(client, `
      INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id)
      VALUES ($1, 'Duplicate request', 'saved', $2)
    `, [alice.userId, planRequest], '23505', 'nutrition_plans_user_id_client_request_id_key');
    await expectConstraint(client, `
      INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id)
      VALUES ($1, 'Another active plan', 'active', 'synthetic-new-request')
    `, [alice.userId], '23505', 'idx_one_active_plan_per_user');
    await expectConstraint(client, `
      INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
      VALUES ($1, $2, $3::date + 1, 2, true)
    `, [alice.userId, bob.planId, planStart], '23503', 'plan_check_ins_plan_id_user_id_fkey');
  });
});

test('a failed commit of an incomplete plan rolls back its account, plan, day, and meal', async (t) => {
  const uid = `t05-rollback-${randomUUID()}`;
  t.after(() => pool.query('DELETE FROM public.app_users WHERE firebase_uid = $1', [uid]));
  const client = await pool.connect();
  let userId;
  let planId;
  let dayId;
  try {
    await client.query('BEGIN');
    userId = await insertAccount(client, uid);
    planId = await insertSavedPlan(client, userId, 'synthetic-incomplete-plan');
    const { rows: [{ id }] } = await client.query(`
      INSERT INTO public.plan_days (plan_id, day_number) VALUES ($1, 1) RETURNING id
    `, [planId]);
    dayId = id;
    await client.query(`
      INSERT INTO public.plan_meals (plan_day_id, meal_type, title) VALUES ($1, 'breakfast', 'Synthetic meal')
    `, [dayId]);
    await assert.rejects(client.query('COMMIT'), { code: '23514', message: /must have exactly 21 days/ });
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      client.release();
    }
  }

  const { rows } = await pool.query(`
    SELECT EXISTS (SELECT 1 FROM public.app_users WHERE id = $1) AS account,
           EXISTS (SELECT 1 FROM public.nutrition_plans WHERE id = $2) AS plan,
           EXISTS (SELECT 1 FROM public.plan_days WHERE id = $3) AS day,
           EXISTS (SELECT 1 FROM public.plan_meals WHERE plan_day_id = $3) AS meal
  `, [userId, planId, dayId]);
  assert.deepEqual(rows, [{ account: false, plan: false, day: false, meal: false }]);
});

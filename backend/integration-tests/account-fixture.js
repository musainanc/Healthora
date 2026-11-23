import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import pg from 'pg';
import apiContract from '../../tests/fixtures/api-contract.json' with { type: 'json' };
import { createApp } from '../src/app.js';
import { localTestConnectionString } from './local-database.js';

export async function accountFixture(t, prefix, beforeAccountCleanup, {
  dateStyle, generateReply, planProposals, explainPdf, aiRateLimit,
} = {}) {
  const connectionString = localTestConnectionString(process.env.TEST_DATABASE_URL);
  const suffix = randomUUID();
  const alice = `${prefix}-alice-${suffix}`;
  const bob = `${prefix}-bob-${suffix}`;
  const admin = new pg.Pool({ connectionString });
  const options = dateStyle ? `-c role=service_role -c DateStyle=${dateStyle}` : '-c role=service_role';
  const pool = new pg.Pool({ connectionString, options });
  const app = createApp({
    allowedOrigins: [],
    pool,
    verifyIdToken: async (token) => token === alice || token === bob ? { uid: token } : undefined,
    generateReply,
    planProposals,
    explainPdf,
    aiRateLimit,
  });
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await beforeAccountCleanup?.(admin, [alice, bob]);
      await admin.query('DELETE FROM public.app_users WHERE firebase_uid = ANY($1::text[])', [[alice, bob]]);
    } finally {
      await Promise.all([pool.end(), admin.end()]);
    }
  });
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}${apiContract.basePath}`;
  return { alice, bob, admin, pool, base };
}

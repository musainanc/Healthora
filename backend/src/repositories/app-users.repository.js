const accountColumns = 'id::text AS id, firebase_uid AS "firebaseUid", display_name AS "displayName"';

export async function findAppUserByFirebaseUid(pool, firebaseUid) {
  const { rows } = await pool.query({
    text: `SELECT ${accountColumns} FROM public.app_users WHERE firebase_uid = $1`,
    values: [firebaseUid],
  });
  return rows[0];
}

export async function bootstrapAppUser(pool, firebaseUid, displayName) {
  const { rows } = await pool.query({
    text: `INSERT INTO public.app_users (firebase_uid, display_name)
           VALUES ($1, $2)
           ON CONFLICT (firebase_uid) DO NOTHING
           RETURNING ${accountColumns}`,
    values: [firebaseUid, displayName],
  });

  // A separate statement can see the winning row after a concurrent insert commits.
  return rows[0] ?? findAppUserByFirebaseUid(pool, firebaseUid);
}

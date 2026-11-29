const weightOrder = 'w.measured_at DESC, w.created_at DESC, w.id DESC';
const latestOwnedWeight = `FROM public.weight_measurements AS w
                       WHERE w.user_id = $1
                       ORDER BY ${weightOrder}
                       LIMIT 1`;
export const latestWeight = `SELECT w.weight_kg ${latestOwnedWeight}`;

const profileColumns = `
  p.user_id::text AS "userId",
  to_char(p.birth_date, 'YYYY-MM-DD') AS "birthDate",
  p.height_cm::float8 AS "heightCm",
  p.sex_for_calculation AS "sexForCalculation",
  p.activity_level AS "activityLevel",
  p.goal_type AS "goalType",
  p.target_weight_kg::float8 AS "targetWeightKg",
  p.dietary_preferences AS "dietaryPreferences",
  p.goal_started_at AS "goalStartedAt",
  p.goal_start_weight_kg::float8 AS "goalStartWeightKg",
  p.updated_at AS "updatedAt"`;

const weightColumns = `
  w.id::text AS id,
  w.user_id::text AS "userId",
  w.weight_kg::float8 AS "weightKg",
  w.measured_at AS "measuredAt",
  w.created_at AS "createdAt",
  w.updated_at AS "updatedAt"`;

function profileResult({ rows: [{ currentWeightKg, ...profile }] }) {
  const onboardingComplete = profile.userId !== null;
  return { profile: onboardingComplete ? profile : null, onboardingComplete, currentWeightKg };
}

export async function findProfile(pool, userId) {
  return profileResult(await pool.query({
    text: `SELECT ${profileColumns}, (${latestWeight})::float8 AS "currentWeightKg"
           FROM (VALUES ($1::bigint)) AS caller(id)
           LEFT JOIN public.user_profiles AS p ON p.user_id = caller.id`,
    values: [userId],
  }));
}

// Only the caller's own dietary preferences, or null without a profile.
export async function findDietaryPreferences(pool, userId) {
  const { rows } = await pool.query({
    text: 'SELECT p.dietary_preferences AS "dietaryPreferences" FROM public.user_profiles AS p WHERE p.user_id = $1',
    values: [userId],
  });
  return rows[0]?.dietaryPreferences ?? null;
}

export async function saveProfile(pool, userId, profile) {
  return profileResult(await pool.query({
    text: `WITH latest AS (${latestWeight}), saved AS (
             INSERT INTO public.user_profiles AS p (
               user_id, birth_date, height_cm, sex_for_calculation, activity_level, goal_type,
               target_weight_kg, dietary_preferences, goal_started_at, goal_start_weight_kg
             )
             VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8,
               CASE WHEN $6::text IS NOT NULL OR $7::numeric IS NOT NULL THEN statement_timestamp() END,
               CASE WHEN $6 IS NOT NULL OR $7 IS NOT NULL THEN (SELECT weight_kg FROM latest) END
             )
             ON CONFLICT (user_id) DO UPDATE SET
               birth_date = EXCLUDED.birth_date,
               height_cm = EXCLUDED.height_cm,
               sex_for_calculation = EXCLUDED.sex_for_calculation,
               activity_level = EXCLUDED.activity_level,
               goal_type = EXCLUDED.goal_type,
               target_weight_kg = EXCLUDED.target_weight_kg,
               dietary_preferences = EXCLUDED.dietary_preferences,
               goal_started_at = CASE
                 WHEN (p.goal_type, p.target_weight_kg) IS DISTINCT FROM
                      (EXCLUDED.goal_type, EXCLUDED.target_weight_kg)
                   THEN EXCLUDED.goal_started_at
                 ELSE p.goal_started_at
               END,
               goal_start_weight_kg = CASE
                 WHEN (p.goal_type, p.target_weight_kg) IS DISTINCT FROM
                      (EXCLUDED.goal_type, EXCLUDED.target_weight_kg)
                   THEN EXCLUDED.goal_start_weight_kg
                 ELSE p.goal_start_weight_kg
               END,
               updated_at = statement_timestamp()
             RETURNING ${profileColumns}
           )
           SELECT saved.*, (SELECT weight_kg FROM latest)::float8 AS "currentWeightKg" FROM saved`,
    values: [
      userId, profile.birthDate, profile.heightCm, profile.sexForCalculation, profile.activityLevel,
      profile.goalType, profile.targetWeightKg, profile.dietaryPreferences,
    ],
  }));
}

export async function saveGoal(pool, userId, { goalType, targetWeightKg }) {
  const result = await pool.query({
    text: `WITH latest AS (${latestWeight}), requested AS (
             SELECT $2::text AS goal_type, $3::numeric AS target_weight_kg
           ), saved AS (
             UPDATE public.user_profiles AS p
             SET goal_type = requested.goal_type,
                 target_weight_kg = requested.target_weight_kg,
                 goal_started_at = CASE
                   WHEN requested.goal_type IS NULL AND requested.target_weight_kg IS NULL THEN NULL
                   WHEN (p.goal_type, p.target_weight_kg) IS NOT DISTINCT FROM
                        (requested.goal_type, requested.target_weight_kg) THEN p.goal_started_at
                   ELSE statement_timestamp()
                 END,
                 goal_start_weight_kg = CASE
                   WHEN requested.goal_type IS NULL AND requested.target_weight_kg IS NULL THEN NULL
                   WHEN (p.goal_type, p.target_weight_kg) IS NOT DISTINCT FROM
                        (requested.goal_type, requested.target_weight_kg) THEN p.goal_start_weight_kg
                   ELSE (SELECT weight_kg FROM latest)
                 END,
                 updated_at = statement_timestamp()
             FROM requested
             WHERE p.user_id = $1
             RETURNING ${profileColumns}
           )
           SELECT saved.*, (SELECT weight_kg FROM latest)::float8 AS "currentWeightKg" FROM saved`,
    values: [userId, goalType, targetWeightKg],
  });
  return result.rows.length ? profileResult(result) : null;
}

export async function listWeights(pool, userId) {
  const { rows } = await pool.query({
    text: `SELECT ${weightColumns} FROM public.weight_measurements AS w
           WHERE w.user_id = $1 ORDER BY ${weightOrder}`,
    values: [userId],
  });
  return { measurements: rows.toReversed(), currentWeightKg: rows[0]?.weightKg ?? null };
}

export async function findLatestWeight(pool, userId) {
  const { rows } = await pool.query({
    text: `SELECT ${weightColumns} ${latestOwnedWeight}`,
    values: [userId],
  });
  return rows[0] ?? null;
}

export async function addWeight(pool, userId, { weightKg, measuredAt }) {
  const { rows } = await pool.query({
    text: `INSERT INTO public.weight_measurements AS w (user_id, weight_kg, measured_at)
           VALUES ($1, $2, COALESCE($3::timestamptz, statement_timestamp()))
           RETURNING ${weightColumns}`,
    values: [userId, weightKg, measuredAt],
  });
  return rows[0];
}

export async function editWeight(pool, userId, id, { weightKg, measuredAt }) {
  const { rows } = await pool.query({
    text: `UPDATE public.weight_measurements AS w
           SET weight_kg = COALESCE($3, w.weight_kg),
               measured_at = COALESCE($4, w.measured_at),
               updated_at = statement_timestamp()
           WHERE w.user_id = $1 AND w.id = $2
           RETURNING ${weightColumns}`,
    values: [userId, id, weightKg, measuredAt],
  });
  return rows[0];
}

export async function removeWeight(pool, userId, id) {
  const { rows } = await pool.query({
    text: 'DELETE FROM public.weight_measurements WHERE user_id = $1 AND id = $2 RETURNING id::text AS id',
    values: [userId, id],
  });
  return rows[0];
}

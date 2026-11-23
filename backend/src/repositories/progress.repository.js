import { latestWeight } from './profile-weights.repository.js';

export async function readProgress(pool, userId) {
  const { rows: [progress] } = await pool.query({
    text: `WITH RECURSIVE today AS (
             SELECT (statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date AS check_date
           ), answer AS (
             SELECT today.check_date, check_in.followed_plan
             FROM today
             LEFT JOIN public.plan_check_ins AS check_in
               ON check_in.user_id = $1 AND check_in.check_date = today.check_date
           ), streak AS (
             SELECT check_in.check_date
             FROM answer
             JOIN public.plan_check_ins AS check_in ON check_in.user_id = $1
               AND check_in.check_date = answer.check_date - (answer.followed_plan IS NULL)::int
               AND check_in.followed_plan
             UNION ALL
             SELECT check_in.check_date
             FROM streak
             JOIN public.plan_check_ins AS check_in ON check_in.user_id = $1
               AND check_in.check_date = streak.check_date - 1 AND check_in.followed_plan
           )
           SELECT to_char(answer.check_date, 'YYYY-MM-DD') AS "checkDate",
                  CASE answer.followed_plan WHEN true THEN 'yes' WHEN false THEN 'no'
                    ELSE 'unanswered' END AS "todayStatus",
                  (SELECT count(*)::int FROM streak) AS "streakCount",
                  (${latestWeight})::float8 AS "currentWeightKg",
                  p.goal_type AS "goalType",
                  p.target_weight_kg::float8 AS "targetWeightKg",
                  p.goal_start_weight_kg::float8 AS "goalStartWeightKg"
           FROM answer
           LEFT JOIN public.user_profiles AS p ON p.user_id = $1`,
    values: [userId],
  });
  return progress;
}

import { ApiError } from '../middleware/errors.js';
import { readPlanWriteDate, withPlanTransaction } from './plans.repository.js';

export function saveTodayCheckIn(pool, userId, { followedPlan, expected }) {
  return withPlanTransaction(pool, userId, async (client) => {
    const today = await readPlanWriteDate(client);
    const { rows: [plan] } = await client.query(
      `SELECT id, (($2::date - start_date) % 21) + 1 AS day_number
       FROM public.nutrition_plans
       WHERE user_id = $1 AND status IN ('active', 'archived') AND start_date IS NOT NULL
         AND $2::date >= GREATEST(start_date, active_from)
         AND (active_until IS NULL OR $2::date < active_until)
       ORDER BY GREATEST(start_date, active_from) DESC, id DESC
       LIMIT 1 FOR SHARE`,
      [userId, today],
    );
    if (expected && (expected.checkDate !== today || expected.planId !== plan?.id)) {
      throw new ApiError(409, 'CHECK_IN_CONTEXT_CHANGED', 'The check-in date or nutrition plan has changed.');
    }
    if (!plan) throw new ApiError(409, 'CHECK_IN_NO_PLAN', 'No nutrition plan applies today.');

    const { rows: [checkIn] } = await client.query(
      `INSERT INTO public.plan_check_ins AS stored
         (user_id, check_date, plan_id, plan_day_number, followed_plan)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, check_date) DO UPDATE SET followed_plan = excluded.followed_plan
       WHERE stored.plan_id = excluded.plan_id
       RETURNING to_char(check_date, 'YYYY-MM-DD') AS "checkDate", plan_id::text AS "planId",
                 plan_day_number AS "planDayNumber", followed_plan AS "followedPlan"`,
      [userId, today, plan.id, plan.day_number, followedPlan],
    );
    if (!checkIn) {
      throw new ApiError(409, 'CHECK_IN_PLAN_CHANGED', 'Today already has an answer for a different plan.');
    }
    return checkIn;
  });
}

export async function readCheckInHistory(pool, userId, { from, to }) {
  const { rows } = await pool.query(
    `WITH dates AS (
       SELECT $2::date + day_offset AS check_date
       FROM generate_series(0, $3::date - $2::date) AS offsets(day_offset)
     )
     SELECT to_char(dates.check_date, 'YYYY-MM-DD') AS "checkDate", check_in.plan_id::text AS "planId",
            check_in.plan_day_number AS "planDayNumber", check_in.followed_plan AS "followedPlan"
     FROM dates
     LEFT JOIN public.plan_check_ins AS check_in ON check_in.user_id = $1
       AND check_in.check_date = dates.check_date
     ORDER BY dates.check_date`,
    [userId, from, to],
  );
  return rows;
}

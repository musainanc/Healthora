// mealsFrom lets the dashboard read adherence history and today's meals together.
export async function readCalendar(pool, userId, { from, to, mealsFrom = from }) {
  const { rows } = await pool.query(
    `WITH dates AS (
       SELECT $2::date + day_offset AS calendar_date
       FROM generate_series(0, $3::date - $2::date) AS offsets(day_offset)
     )
     SELECT to_char(dates.calendar_date, 'YYYY-MM-DD') AS date,
            plan.id::text AS "planId", day.day_number AS "dayNumber",
            day.calorie_target::float8 AS "calorieTargetKcal",
            day.protein_target_g::float8 AS "proteinTargetG",
            check_in.followed_plan AS "followedPlan", COALESCE(content.meals, '[]'::jsonb) AS meals
     FROM dates
     LEFT JOIN LATERAL (
       SELECT id, start_date FROM public.nutrition_plans
       WHERE user_id = $1 AND status IN ('active', 'archived') AND start_date IS NOT NULL
         AND dates.calendar_date >= GREATEST(start_date, active_from)
         AND (active_until IS NULL OR dates.calendar_date < active_until)
       ORDER BY GREATEST(start_date, active_from) DESC, id DESC
       LIMIT 1
     ) AS plan ON true
     LEFT JOIN public.plan_days AS day ON day.plan_id = plan.id
       AND day.day_number = ((dates.calendar_date - plan.start_date) % 21) + 1
     LEFT JOIN public.plan_check_ins AS check_in ON check_in.user_id = $1
       AND check_in.check_date = dates.calendar_date AND check_in.plan_id = plan.id
     LEFT JOIN LATERAL (
       SELECT jsonb_agg(jsonb_build_object(
         'mealType', meal_type, 'title', title, 'description', description,
         'portionDescription', portion_description, 'caloriesKcal', calories,
         'proteinG', protein_g, 'carbsG', carbs_g, 'fatG', fat_g
       ) ORDER BY sort_order, id) AS meals
       FROM public.plan_meals WHERE plan_day_id = day.id AND dates.calendar_date >= $4::date
     ) AS content ON true
     ORDER BY dates.calendar_date`,
    [userId, from, to, mealsFrom],
  );
  return { days: rows };
}

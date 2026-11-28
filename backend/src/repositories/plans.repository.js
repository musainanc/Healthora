import { ApiError } from '../middleware/errors.js';
import { allowedPlanMeals, verifyPlanDiet } from '../services/plan-diet.service.js';

const planColumns = `id::text AS id, title, version, status, repeat_mode AS "repeatMode",
  to_char(start_date, 'YYYY-MM-DD') AS "startDate", to_char(active_from, 'YYYY-MM-DD') AS "activeFrom",
  to_char(active_until, 'YYYY-MM-DD') AS "activeUntil", created_at AS "createdAt"`;

export async function listOwnedPlans(pool, userId, beforeId) {
  const pageSize = 25;
  const { rows } = await pool.query(
    `SELECT ${planColumns} FROM public.nutrition_plans
     WHERE user_id = $1 AND ($2::bigint IS NULL OR nutrition_plans.id < $2)
     ORDER BY nutrition_plans.id DESC LIMIT $3`,
    [userId, beforeId, pageSize + 1],
  );
  const plans = rows.slice(0, pageSize);
  return { plans, nextBeforeId: rows.length > pageSize ? plans.at(-1).id : null };
}

export async function findActivePlan(pool, userId) {
  const { rows } = await pool.query(
    `SELECT ${planColumns} FROM public.nutrition_plans WHERE user_id = $1 AND status = 'active'`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function withPlanTransaction(pool, userId, write) {
  const client = await pool.connect();
  let discardClient = false;
  try {
    await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
    // Activation and check-ins serialize before reading today's plan or answer.
    const { rowCount } = await client.query(
      'SELECT id FROM public.app_users WHERE id = $1 FOR NO KEY UPDATE', [userId],
    );
    const result = rowCount ? await write(client) : null;
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      discardClient = true;
    }
    throw error;
  } finally {
    client.release(discardClient);
  }
}

export async function readPlanWriteDate(client) {
  const { rows: [{ today }] } = await client.query(
    "SELECT to_char(statement_timestamp() AT TIME ZONE 'Europe/Istanbul', 'YYYY-MM-DD') AS today",
  );
  return today;
}

function nextCalendarDate(date) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

// The title is the only field a user edits on a saved plan, so no plan transaction is needed.
export async function renamePlan(pool, userId, planId, title) {
  try {
    const { rows } = await pool.query(
      `UPDATE public.nutrition_plans SET title = $3 WHERE user_id = $1 AND id = $2 RETURNING ${planColumns}`,
      [userId, planId, title],
    );
    return rows[0] ?? null;
  } catch (error) {
    // Before migration 002, the published-plan guard also protected titles.
    if (error?.code === '23514') {
      throw new ApiError(409, 'PLAN_RENAME_UNAVAILABLE', 'This plan cannot be renamed yet.');
    }
    throw error;
  }
}

// Deleting a plan also deletes the check-ins recorded for it, which the client confirms first.
export function deletePlan(pool, userId, planId) {
  return withPlanTransaction(pool, userId, async (client) => {
    const { rows: [plan] } = await client.query(
      'SELECT id, status FROM public.nutrition_plans WHERE user_id = $1 AND id = $2 FOR UPDATE', [userId, planId],
    );
    if (!plan) return null;
    await client.query('DELETE FROM public.plan_check_ins WHERE user_id = $1 AND plan_id = $2', [userId, planId]);
    const { rows: [deleted] } = await client.query(
      'DELETE FROM public.nutrition_plans WHERE user_id = $1 AND id = $2 RETURNING id::text AS id', [userId, planId],
    );
    return deleted;
  });
}

export function savePlan(pool, userId, { clientRequestId, title, days }) {
  return withPlanTransaction(pool, userId, async (client) => {
    const existing = await client.query(
      `SELECT ${planColumns} FROM public.nutrition_plans WHERE user_id = $1 AND client_request_id = $2`,
      [userId, clientRequestId],
    );
    if (existing.rowCount) return { plan: existing.rows[0], created: false };

    const profile = await client.query(
      'SELECT dietary_preferences FROM public.user_profiles WHERE user_id = $1 FOR SHARE', [userId],
    );
    verifyPlanDiet({ days }, allowedPlanMeals(profile.rows[0]?.dietary_preferences));

    const { rows: [plan] } = await client.query(
      `INSERT INTO public.nutrition_plans (user_id, client_request_id, title, status)
       VALUES ($1, $2, $3, 'saved') RETURNING ${planColumns}`,
      [userId, clientRequestId, title],
    );
    await client.query(
      `WITH input_days AS (
         SELECT * FROM jsonb_to_recordset($2::jsonb)
           AS day("dayNumber" integer, "calorieTargetKcal" numeric, "proteinTargetG" numeric, meals jsonb)
       ), inserted_days AS (
         INSERT INTO public.plan_days (plan_id, day_number, calorie_target, protein_target_g)
         SELECT $1, "dayNumber", "calorieTargetKcal", "proteinTargetG" FROM input_days
         RETURNING id, day_number
       )
       INSERT INTO public.plan_meals
         (plan_day_id, sort_order, meal_type, title, description, portion_description, calories, protein_g, carbs_g, fat_g)
       SELECT inserted_days.id, meal.position, meal.value->>'mealType', meal.value->>'title',
              meal.value->>'description', meal.value->>'portionDescription',
              (meal.value->>'caloriesKcal')::numeric, (meal.value->>'proteinG')::numeric,
              (meal.value->>'carbsG')::numeric, (meal.value->>'fatG')::numeric
       FROM inserted_days
       JOIN input_days ON input_days."dayNumber" = inserted_days.day_number
       CROSS JOIN LATERAL jsonb_array_elements(input_days.meals) WITH ORDINALITY AS meal(value, position)`,
      [plan.id, JSON.stringify(days)],
    );
    return { plan, created: true };
  });
}

export function activatePlan(pool, userId, planId) {
  return withPlanTransaction(pool, userId, async (client) => {
    const { rows: [plan] } = await client.query(
      `SELECT ${planColumns} FROM public.nutrition_plans WHERE user_id = $1 AND id = $2 FOR UPDATE`,
      [userId, planId],
    );
    if (!plan || plan.status === 'active') return plan;
    if (plan.status !== 'saved') {
      throw new ApiError(409, 'PLAN_NOT_SAVED', 'Only a saved plan can be activated.');
    }

    // The check-in trigger takes a share lock on this row. Read check-ins after acquiring it.
    await client.query(
      "SELECT id FROM public.nutrition_plans WHERE user_id = $1 AND status = 'active' FOR UPDATE", [userId],
    );
    const today = await readPlanWriteDate(client);
    const checkIn = await client.query(
      'SELECT 1 FROM public.plan_check_ins WHERE user_id = $1 AND check_date = $2', [userId, today],
    );
    // Today's answer stays with the plan it was given for. After a same-day check-in, the replaced
    // plan still applies today and the new plan starts tomorrow, so no check-in is rewritten.
    const startDate = checkIn.rowCount ? nextCalendarDate(today) : today;

    await client.query(
      `UPDATE public.nutrition_plans SET status = 'archived', active_until = $2
       WHERE user_id = $1 AND status = 'active'`, [userId, startDate],
    );
    const { rows: [activated] } = await client.query(
      `UPDATE public.nutrition_plans SET status = 'active', start_date = $3,
         active_from = $3, active_until = NULL
       WHERE user_id = $1 AND id = $2 RETURNING ${planColumns}`, [userId, planId, startDate],
    );
    return activated;
  });
}


export async function findOwnedPlan(pool, userId, planId) {
  const { rows } = await pool.query(
    `SELECT ${planColumns}, (
       SELECT jsonb_agg(jsonb_build_object(
         'dayNumber', d.day_number, 'calorieTargetKcal', d.calorie_target,
         'proteinTargetG', d.protein_target_g, 'meals', (
           SELECT jsonb_agg(jsonb_build_object(
             'mealType', m.meal_type, 'title', m.title, 'description', m.description,
             'portionDescription', m.portion_description, 'caloriesKcal', m.calories,
             'proteinG', m.protein_g, 'carbsG', m.carbs_g, 'fatG', m.fat_g
           ) ORDER BY m.sort_order)
           FROM public.plan_meals m WHERE m.plan_day_id = d.id
         )
       ) ORDER BY d.day_number)
       FROM public.plan_days d WHERE d.plan_id = p.id
     ) AS days FROM public.nutrition_plans p WHERE p.user_id = $1 AND p.id = $2`,
    [userId, planId],
  );
  return rows[0] ?? null;
}

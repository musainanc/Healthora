import { randomUUID } from 'node:crypto';

export const planStart = '2026-01-01';
export const planRequest = 'synthetic-plan-request';

export async function insertAccount(client, uid) {
  const { rows: [{ id }] } = await client.query(
    'INSERT INTO public.app_users (firebase_uid) VALUES ($1) RETURNING id', [uid],
  );
  return id;
}

export async function insertSavedPlan(client, userId, requestId) {
  const { rows: [{ id }] } = await client.query(`
    INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id)
    VALUES ($1, 'Synthetic meal plan', 'saved', $2) RETURNING id
  `, [userId, requestId]);
  return id;
}

async function createFixtureAccount(client, label) {
  const uid = `t05-${label}-${randomUUID()}`;
  const userId = await insertAccount(client, uid);
  await client.query(`
    INSERT INTO public.user_profiles (user_id, birth_date, height_cm) VALUES ($1, '2000-02-29', 170)
  `, [userId]);
  const { rows: [{ id: weightId }] } = await client.query(`
    INSERT INTO public.weight_measurements (user_id, weight_kg, measured_at)
    VALUES ($1, 70, '2025-12-31T12:00:00Z') RETURNING id
  `, [userId]);

  const planId = await insertSavedPlan(client, userId, planRequest);
  const { rows: days } = await client.query(`
    INSERT INTO public.plan_days (plan_id, day_number)
    SELECT $1, day_number FROM generate_series(1, 21) AS day_number
    RETURNING id
  `, [planId]);
  const { rows: meals } = await client.query(`
    INSERT INTO public.plan_meals (plan_day_id, meal_type, title)
    SELECT id, 'breakfast', 'Synthetic breakfast' FROM public.plan_days WHERE plan_id = $1
    RETURNING id
  `, [planId]);
  await client.query(`
    UPDATE public.nutrition_plans SET status = 'active', start_date = $2, active_from = $2 WHERE id = $1
  `, [planId, planStart]);
  const { rows: [{ id: checkInId }] } = await client.query(`
    INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 1, true) RETURNING id
  `, [userId, planId, planStart]);

  const { rows: [{ id: conversationId }] } = await client.query(`
    INSERT INTO public.ai_conversations (user_id, title) VALUES ($1, 'Synthetic conversation') RETURNING id
  `, [userId]);
  const { rows: messages } = await client.query(`
    INSERT INTO public.ai_messages (conversation_id, sequence_number, role, content)
    VALUES ($1, 1, 'user', 'Synthetic question'), ($1, 2, 'assistant', 'Synthetic reply') RETURNING id
  `, [conversationId]);

  return {
    uid,
    userId,
    planId,
    rows: {
      app_users: [userId],
      user_profiles: [userId],
      weight_measurements: [weightId],
      nutrition_plans: [planId],
      plan_days: days.map(({ id }) => id),
      plan_meals: meals.map(({ id }) => id),
      plan_check_ins: [checkInId],
      ai_conversations: [conversationId],
      ai_messages: messages.map(({ id }) => id),
    },
  };
}

export async function seedFixtureAccounts(client) {
  const alice = await createFixtureAccount(client, 'alice');
  const bob = await createFixtureAccount(client, 'bob');
  // The fixture transaction is rolled back, so validate the deferred plan constraints now.
  await client.query('SET CONSTRAINTS ALL IMMEDIATE');
  return { alice, bob };
}

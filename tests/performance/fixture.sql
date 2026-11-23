-- Set healthora.performance_fixture_uid in this transaction before running.
-- Use a dedicated synthetic Firebase identity in the authorized staging database.
DO $fixture$
DECLARE
  fixture_uid text := current_setting('healthora.performance_fixture_uid', true);
  fixture_user_id bigint;
  fixture_plan_id bigint;
  fixture_start date;
  today date := (statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date;
BEGIN
  IF fixture_uid IS NULL OR fixture_uid !~ '^[A-Za-z0-9_-]{1,128}$' THEN
    RAISE EXCEPTION 'Set the dedicated performance fixture Firebase UID';
  END IF;

  INSERT INTO public.app_users (firebase_uid, display_name)
  VALUES (fixture_uid, 'Healthora performance fixture')
  ON CONFLICT (firebase_uid) DO NOTHING;

  SELECT id INTO fixture_user_id FROM public.app_users
  WHERE firebase_uid = fixture_uid AND display_name = 'Healthora performance fixture'
  FOR NO KEY UPDATE;
  IF fixture_user_id IS NULL THEN
    RAISE EXCEPTION 'The Firebase UID belongs to an existing non-fixture account';
  END IF;

  SELECT id, start_date INTO fixture_plan_id, fixture_start FROM public.nutrition_plans
  WHERE user_id = fixture_user_id AND client_request_id = 't07-performance-fixture' AND status = 'active';

  IF fixture_plan_id IS NULL THEN
    fixture_start := today - 20;
    INSERT INTO public.user_profiles
      (user_id, birth_date, height_cm, sex_for_calculation, activity_level, goal_type, target_weight_kg,
       goal_started_at, goal_start_weight_kg)
    VALUES (fixture_user_id, '2000-01-01', 172, 'female', 'moderately_active', 'weight_loss', 65,
            statement_timestamp() - interval '20 days', 73);

    INSERT INTO public.weight_measurements (user_id, weight_kg, measured_at)
    VALUES (fixture_user_id, 73, statement_timestamp() - interval '20 days'),
           (fixture_user_id, 72, statement_timestamp() - interval '10 days'),
           (fixture_user_id, 71, statement_timestamp() - interval '1 day');

    INSERT INTO public.nutrition_plans (user_id, title, status, client_request_id)
    VALUES (fixture_user_id, 'Healthora performance fixture', 'saved', 't07-performance-fixture')
    RETURNING id INTO fixture_plan_id;

    INSERT INTO public.plan_days (plan_id, day_number, calorie_target, protein_target_g)
    SELECT fixture_plan_id, day_number, 1950, 90 FROM generate_series(1, 21) AS days(day_number);

    INSERT INTO public.plan_meals (plan_day_id, meal_type, sort_order, title, calories, protein_g, carbs_g, fat_g)
    SELECT day.id, meal.kind, meal.position, meal.title, meal.calories, meal.protein, meal.carbs, meal.fat
    FROM public.plan_days AS day
    CROSS JOIN (VALUES ('breakfast', 1, 'Synthetic oat bowl', 400, 20, 55, 10),
                       ('lunch', 2, 'Synthetic lentil bowl', 650, 30, 80, 22),
                       ('dinner', 3, 'Synthetic rice bowl', 750, 40, 90, 25))
      AS meal(kind, position, title, calories, protein, carbs, fat)
    WHERE day.plan_id = fixture_plan_id;

    UPDATE public.nutrition_plans
    SET status = 'active', start_date = fixture_start, active_from = fixture_start
    WHERE id = fixture_plan_id;
  END IF;

  INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
  SELECT fixture_user_id, fixture_plan_id, today - days_ago,
         ((today - days_ago - fixture_start) % 21) + 1, days_ago <> 3
  FROM generate_series(1, 4) AS dates(days_ago)
  ON CONFLICT (user_id, check_date) DO NOTHING;
END;
$fixture$;

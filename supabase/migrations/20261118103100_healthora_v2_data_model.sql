-- Run atomically with the v2 schema. Stop if application data appeared after inspection.
LOCK TABLE public.diet_plan_days, public.diet_plans, public.health_profiles,
    public.planned_meals, public.progress_trackers, public.users, public.weight_goals,
    public.weight_measurements IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    legacy_table TEXT;
    has_rows BOOLEAN;
BEGIN
    FOREACH legacy_table IN ARRAY ARRAY[
        'diet_plan_days', 'diet_plans', 'health_profiles', 'planned_meals',
        'progress_trackers', 'users', 'weight_goals', 'weight_measurements'
    ]
    LOOP
        EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I)', legacy_table)
            INTO has_rows;
        IF has_rows THEN
            RAISE EXCEPTION 'Legacy table public.% now contains data. Migration aborted.', legacy_table;
        END IF;
    END LOOP;
END;
$$;

CREATE SCHEMA healthora_legacy_v1;
REVOKE ALL ON SCHEMA healthora_legacy_v1 FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.diet_plan_days SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.diet_plans SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.health_profiles SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.planned_meals SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.progress_trackers SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.users SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.weight_goals SET SCHEMA healthora_legacy_v1;
ALTER TABLE public.weight_measurements SET SCHEMA healthora_legacy_v1;

-- Healthora v2. Fresh Supabase installations use this schema.
-- Save each plan with its 21 days and all meals in one transaction.
-- Calendar dates represent Europe/Istanbul local days. Send BIGINT IDs as API strings.

CREATE TABLE public.app_users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    firebase_uid TEXT NOT NULL UNIQUE,
    display_name TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.user_profiles (
    user_id BIGINT PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
    birth_date DATE,
    height_cm NUMERIC(5,2) CHECK (height_cm > 0),
    sex_for_calculation TEXT,
    activity_level TEXT,
    goal_type TEXT,
    target_weight_kg NUMERIC(5,2) CHECK (target_weight_kg > 0),
    goal_started_at TIMESTAMPTZ,
    goal_start_weight_kg NUMERIC(5,2) CHECK (goal_start_weight_kg > 0),
    dietary_preferences JSONB,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.weight_measurements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    weight_kg NUMERIC(5,2) NOT NULL CHECK (weight_kg > 0),
    measured_at TIMESTAMPTZ NOT NULL CHECK (measured_at <= statement_timestamp()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_weight_measurements_latest
    ON public.weight_measurements (user_id, measured_at DESC, created_at DESC, id DESC);

CREATE TABLE public.nutrition_plans (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL CHECK (status IN ('saved', 'active', 'archived')),
    start_date DATE,
    repeat_mode TEXT NOT NULL DEFAULT 'cycle_21',
    generation_context JSONB,
    client_request_id TEXT NOT NULL,
    active_from DATE,
    active_until DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, client_request_id),
    UNIQUE (id, user_id)
);

CREATE UNIQUE INDEX idx_one_active_plan_per_user
    ON public.nutrition_plans (user_id) WHERE status = 'active';

CREATE TABLE public.plan_days (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_id BIGINT NOT NULL REFERENCES public.nutrition_plans(id) ON DELETE CASCADE,
    day_number INTEGER NOT NULL CHECK (day_number BETWEEN 1 AND 21),
    calorie_target NUMERIC(7,2) CHECK (calorie_target >= 0),
    protein_target_g NUMERIC(6,2) CHECK (protein_target_g >= 0),
    UNIQUE (plan_id, day_number)
);

CREATE TABLE public.plan_meals (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    plan_day_id BIGINT NOT NULL REFERENCES public.plan_days(id) ON DELETE CASCADE,
    meal_type TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 1,
    title TEXT NOT NULL,
    description TEXT,
    portion_description TEXT,
    calories NUMERIC(7,2) CHECK (calories >= 0),
    protein_g NUMERIC(6,2) CHECK (protein_g >= 0),
    carbs_g NUMERIC(6,2) CHECK (carbs_g >= 0),
    fat_g NUMERIC(6,2) CHECK (fat_g >= 0)
);

CREATE INDEX idx_plan_meals_day ON public.plan_meals (plan_day_id);

CREATE TABLE public.plan_check_ins (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    plan_id BIGINT NOT NULL,
    check_date DATE NOT NULL,
    plan_day_number INTEGER NOT NULL CHECK (plan_day_number BETWEEN 1 AND 21),
    followed_plan BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, check_date),
    FOREIGN KEY (plan_id, user_id) REFERENCES public.nutrition_plans(id, user_id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_plan_check_ins_plan ON public.plan_check_ins (plan_id, user_id);

CREATE TABLE public.ai_conversations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    title TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_conversations_user ON public.ai_conversations (user_id);

CREATE TABLE public.ai_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
    sequence_number INTEGER NOT NULL CHECK (sequence_number >= 1),
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
    source_references JSONB,
    request_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (conversation_id, sequence_number),
    UNIQUE (conversation_id, request_id, role)
);

-- Serialize edits to a plan's children against activation and other child edits.
-- A write to the parent also prevents write skew at repeatable-read isolation.
CREATE FUNCTION public.guard_plan_children() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    old_parent BIGINT;
    new_parent BIGINT;
    parent RECORD;
BEGIN
    IF TG_TABLE_NAME = 'plan_days' THEN
        IF TG_OP <> 'INSERT' THEN old_parent := OLD.plan_id; END IF;
        IF TG_OP <> 'DELETE' THEN new_parent := NEW.plan_id; END IF;
    ELSE
        IF TG_OP <> 'INSERT' THEN
            SELECT plan_id INTO old_parent FROM public.plan_days WHERE id = OLD.plan_day_id;
        END IF;
        IF TG_OP <> 'DELETE' THEN
            SELECT plan_id INTO new_parent FROM public.plan_days WHERE id = NEW.plan_day_id;
        END IF;
    END IF;

    FOR parent IN
        SELECT id, status FROM public.nutrition_plans
        WHERE id IN (old_parent, new_parent)
        ORDER BY id FOR UPDATE
    LOOP
        IF parent.status <> 'saved' THEN
            RAISE EXCEPTION 'Create a new plan version to change published content'
                USING ERRCODE = '23514';
        END IF;
        UPDATE public.nutrition_plans SET status = parent.status WHERE id = parent.id;
    END LOOP;
    RETURN NULL;
END;
$$;

CREATE TRIGGER guard_plan_days
    AFTER INSERT OR UPDATE OR DELETE ON public.plan_days
    FOR EACH ROW EXECUTE FUNCTION public.guard_plan_children();

CREATE TRIGGER guard_plan_meals
    AFTER INSERT OR UPDATE OR DELETE ON public.plan_meals
    FOR EACH ROW EXECUTE FUNCTION public.guard_plan_children();

CREATE FUNCTION public.guard_published_plan() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF OLD.status <> 'saved' AND (
        NEW.status = 'saved' OR
        (NEW.id, NEW.user_id, NEW.title, NEW.version, NEW.start_date, NEW.repeat_mode,
         NEW.generation_context, NEW.client_request_id, NEW.active_from, NEW.created_at)
        IS DISTINCT FROM
        (OLD.id, OLD.user_id, OLD.title, OLD.version, OLD.start_date, OLD.repeat_mode,
         OLD.generation_context, OLD.client_request_id, OLD.active_from, OLD.created_at)
    ) THEN
        RAISE EXCEPTION 'Create a new plan version to change published content'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER guard_published_plan
    BEFORE UPDATE ON public.nutrition_plans
    FOR EACH ROW EXECUTE FUNCTION public.guard_published_plan();

CREATE FUNCTION public.validate_plan_shape() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    previous_id BIGINT;
    next_id BIGINT;
    affected_id BIGINT;
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'nutrition_plans' THEN
            next_id := NEW.id;
        WHEN 'plan_days' THEN
            IF TG_OP <> 'INSERT' THEN previous_id := OLD.plan_id; END IF;
            IF TG_OP <> 'DELETE' THEN next_id := NEW.plan_id; END IF;
        WHEN 'plan_meals' THEN
            IF TG_OP <> 'INSERT' THEN
                SELECT plan_id INTO previous_id FROM public.plan_days WHERE id = OLD.plan_day_id;
            END IF;
            IF TG_OP <> 'DELETE' THEN
                SELECT plan_id INTO next_id FROM public.plan_days WHERE id = NEW.plan_day_id;
            END IF;
    END CASE;

    FOR affected_id IN
        SELECT id FROM public.nutrition_plans WHERE id IN (previous_id, next_id)
    LOOP
        IF (SELECT count(*) FROM public.plan_days WHERE plan_id = affected_id) <> 21 THEN
            RAISE EXCEPTION 'Plan % must have exactly 21 days', affected_id USING ERRCODE = '23514';
        END IF;
        IF EXISTS (
            SELECT 1 FROM public.plan_days AS day
            WHERE day.plan_id = affected_id
              AND NOT EXISTS (SELECT 1 FROM public.plan_meals WHERE plan_day_id = day.id)
        ) THEN
            RAISE EXCEPTION 'Each day in plan % must have a meal', affected_id USING ERRCODE = '23514';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER validate_new_plan
    AFTER INSERT ON public.nutrition_plans
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.validate_plan_shape();

CREATE CONSTRAINT TRIGGER validate_plan_days
    AFTER INSERT OR UPDATE OR DELETE ON public.plan_days
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.validate_plan_shape();

CREATE CONSTRAINT TRIGGER validate_plan_meals
    AFTER INSERT OR UPDATE OR DELETE ON public.plan_meals
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.validate_plan_shape();

-- active_until is the first calendar day when the replaced plan no longer applies.
CREATE FUNCTION public.validate_check_in_day() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    plan public.nutrition_plans%ROWTYPE;
BEGIN
    SELECT * INTO plan FROM public.nutrition_plans
    WHERE id = NEW.plan_id AND user_id = NEW.user_id FOR SHARE;
    -- Let the composite foreign key reject missing or foreign-owned plans.
    IF FOUND AND (
        plan.status = 'saved' OR plan.start_date IS NULL
        OR NEW.check_date < GREATEST(plan.start_date, plan.active_from)
        OR (plan.active_until IS NOT NULL AND NEW.check_date >= plan.active_until)
        OR NEW.plan_day_number <> ((NEW.check_date - plan.start_date) % 21) + 1
    ) THEN
        RAISE EXCEPTION 'Check-in date and cycle day must match the applicable plan'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_check_in_day
    BEFORE INSERT OR UPDATE OF plan_id, user_id, check_date, plan_day_number
    ON public.plan_check_ins FOR EACH ROW EXECUTE FUNCTION public.validate_check_in_day();

-- Firebase token verification is performed by hosted Supabase Third-Party Auth.
-- Compare the text subject to firebase_uid. The trusted backend handles writes.
CREATE FUNCTION public.healthora_firebase_subject() RETURNS TEXT
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT CASE
        WHEN auth.jwt()->>'iss' = 'https://securetoken.google.com/' || (auth.jwt()->>'aud')
        THEN NULLIF(auth.jwt()->>'sub', '')
    END
$$;

DO $$
DECLARE
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'app_users', 'user_profiles', 'weight_measurements', 'nutrition_plans',
        'plan_days', 'plan_meals', 'plan_check_ins', 'ai_conversations', 'ai_messages'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon, authenticated', table_name);
        EXECUTE format('GRANT SELECT ON TABLE public.%I TO authenticated', table_name);
        EXECUTE format(
            'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', table_name
        );
    END LOOP;

    FOREACH table_name IN ARRAY ARRAY[
        'user_profiles', 'weight_measurements', 'nutrition_plans', 'plan_check_ins', 'ai_conversations'
    ]
    LOOP
        EXECUTE format(
            'CREATE POLICY read_own_rows ON public.%I FOR SELECT TO authenticated
             USING (user_id IN (SELECT id FROM public.app_users))', table_name
        );
    END LOOP;
END;
$$;

CREATE POLICY read_own_rows ON public.app_users FOR SELECT TO authenticated
    USING (firebase_uid = (SELECT public.healthora_firebase_subject()));

CREATE POLICY read_own_rows ON public.plan_days FOR SELECT TO authenticated
    USING (plan_id IN (SELECT id FROM public.nutrition_plans));

CREATE POLICY read_own_rows ON public.plan_meals FOR SELECT TO authenticated
    USING (plan_day_id IN (SELECT id FROM public.plan_days));

CREATE POLICY read_own_rows ON public.ai_messages FOR SELECT TO authenticated
    USING (conversation_id IN (SELECT id FROM public.ai_conversations));

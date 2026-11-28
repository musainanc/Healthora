-- Plan titles are labels chosen by the user. Renaming a plan changes none of its days, meals,
-- cycle dates or recorded check-ins, so active and archived plans may now change their title.
-- Every other published field stays protected, and a published plan still cannot return to saved.
CREATE OR REPLACE FUNCTION public.guard_published_plan() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    IF OLD.status <> 'saved' AND (
        NEW.status = 'saved' OR
        (NEW.id, NEW.user_id, NEW.version, NEW.start_date, NEW.repeat_mode,
         NEW.generation_context, NEW.client_request_id, NEW.active_from, NEW.created_at)
        IS DISTINCT FROM
        (OLD.id, OLD.user_id, OLD.version, OLD.start_date, OLD.repeat_mode,
         OLD.generation_context, OLD.client_request_id, OLD.active_from, OLD.created_at)
    ) THEN
        RAISE EXCEPTION 'Create a new plan version to change published content'
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TABLE users (
    id BIGINT PRIMARY KEY,
    display_name TEXT NOT NULL
);

CREATE TABLE health_profiles (
    user_id BIGINT PRIMARY KEY,
    birth_date DATE NOT NULL,
    height_cm NUMERIC(5,2) NOT NULL,
    gender VARCHAR(32) NOT NULL,
    activity_level VARCHAR(32) NOT NULL,

    CONSTRAINT health_profiles_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE weight_measurements (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    weight_kg NUMERIC(6,2) NOT NULL,
    measured_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT weight_measurements_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE weight_goals (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    goal_type VARCHAR(16) NOT NULL,
    target_weight_kg NUMERIC(6,2) NOT NULL,
    status VARCHAR(32) NOT NULL,

    CONSTRAINT weight_goals_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id),

    CONSTRAINT weight_goals_goal_type_check
        CHECK (goal_type IN ('loss', 'maintenance', 'gain'))
);

CREATE TABLE progress_trackers (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,

    CONSTRAINT progress_trackers_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id),

    CONSTRAINT progress_trackers_date_range_check
        CHECK (end_date >= start_date)
);

CREATE TABLE diet_plans (
    id BIGINT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    status VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,

    CONSTRAINT diet_plans_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id)
);

CREATE TABLE diet_plan_days (
    id BIGINT PRIMARY KEY,
    diet_plan_id BIGINT NOT NULL,
    week_number SMALLINT NOT NULL,
    day_of_week VARCHAR(9) NOT NULL,

    CONSTRAINT diet_plan_days_plan_fk
        FOREIGN KEY (diet_plan_id) REFERENCES diet_plans (id),

    CONSTRAINT diet_plan_days_week_number_check
        CHECK (week_number BETWEEN 1 AND 3),

    CONSTRAINT diet_plan_days_day_of_week_check
        CHECK (
            day_of_week IN (
                'Monday',
                'Tuesday',
                'Wednesday',
                'Thursday',
                'Friday',
                'Saturday',
                'Sunday'
            )
        ),

    CONSTRAINT diet_plan_days_plan_week_day_unique
        UNIQUE (diet_plan_id, week_number, day_of_week)
);

CREATE TABLE planned_meals (
    id BIGINT PRIMARY KEY,
    diet_plan_day_id BIGINT NOT NULL,
    meal_type VARCHAR(32) NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,

    CONSTRAINT planned_meals_plan_day_fk
        FOREIGN KEY (diet_plan_day_id) REFERENCES diet_plan_days (id)
);

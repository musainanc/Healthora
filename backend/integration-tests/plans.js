import assert from 'node:assert/strict';
import { test } from 'node:test';
import { savePlan } from '../src/repositories/plans.repository.js';
import { readPlanSave } from '../src/validation/plans.js';
import { accountFixture } from './account-fixture.js';

function payload(clientRequestId) {
  const days = Array.from({ length: 21 }, (_, index) => ({
    dayNumber: index + 1, meals: [{ mealType: 'breakfast', title: 'Oat bowl' }],
  }));
  days[0].meals.push({ mealType: 'snack', title: 'Apple', caloriesKcal: 0 });
  return { clientRequestId, plan: { title: ' Fixture plan ', days: days.reverse() } };
}

async function cleanUpCheckIns(db, users) {
  await db.query(`DELETE FROM public.plan_check_ins WHERE user_id IN
    (SELECT id FROM public.app_users WHERE firebase_uid = ANY($1::text[]))`, [users]);
}

async function calendar(base, caller, from, to = from) {
  const response = await fetch(`${base}/calendar?from=${from}&to=${to}`, {
    headers: { Authorization: `Bearer ${caller}` },
  });
  const body = await response.json();
  assert.equal(response.status, 200, JSON.stringify(body));
  return body.days;
}

test('G09 saves and activates owned plans transactionally in PostgreSQL', async (t) => {
  const { alice, bob, admin, pool, base } = await accountFixture(t, 'g09', cleanUpCheckIns);

  async function post(caller, path, body) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  }

  async function save(key, caller = alice) {
    const response = await post(caller, '/plans', payload(key));
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.plan;
  }

  const activate = (id, caller = alice) => post(caller, `/plans/${id}/activate`);
  const { body: { userId } } = await post(alice, '/auth/bootstrap');
  const { body: { userId: bobId } } = await post(bob, '/auth/bootstrap');

  const duplicates = await Promise.all([post(alice, '/plans', payload('old')), post(alice, '/plans', payload('old'))]);
  assert.deepEqual(duplicates.map(({ status }) => status).sort((left, right) => left - right), [200, 201]);
  const { plan: old } = duplicates[0].body;
  assert.deepEqual(duplicates[1].body.plan, old);
  assert.equal(old.status, 'saved');
  assert.equal(old.startDate, null);
  assert.equal(old.activeFrom, null);
  assert.equal(old.title, 'Fixture plan');
  assert.notEqual((await save('old', bob)).id, old.id);
  assert.deepEqual(await activate(old.id, bob), await activate('9223372036854775807', bob));
  await admin.query('INSERT INTO public.user_profiles (user_id, dietary_preferences) VALUES ($1, $2)', [
    bobId, JSON.stringify({ allergies: ['peanuts'] }),
  ]);
  const unverified = await post(bob, '/plans', payload('unverified'));
  assert.equal(unverified.status, 422);
  assert.equal(unverified.body.error.code, 'PLAN_DIET_UNVERIFIED');
  assert.equal((await activate(old.id, bob)).status, 404);

  const { rows: meals } = await admin.query(
    `SELECT day_number, sort_order, calories FROM public.plan_days
     JOIN public.plan_meals ON plan_day_id = plan_days.id
     WHERE plan_id = $1 ORDER BY day_number, sort_order`, [old.id],
  );
  assert.deepEqual(meals.map(({ day_number }) => day_number), [1, ...Array.from({ length: 21 }, (_, i) => i + 1)]);
  assert.deepEqual(meals.slice(0, 2), [
    { day_number: 1, sort_order: 1, calories: null },
    { day_number: 1, sort_order: 2, calories: '0.00' },
  ]);

  // Bypass HTTP validation deliberately to fail the deferred SQL constraint at COMMIT.
  const broken = readPlanSave(payload('rollback'));
  broken.days.pop();
  await assert.rejects(savePlan(pool, userId, broken), { code: '23514' });
  const { rowCount: remaining } = await admin.query(
    'SELECT id FROM public.nutrition_plans WHERE user_id = $1 AND client_request_id = $2', [userId, 'rollback'],
  );
  assert.equal(remaining, 0);
  const first = await save('rollback');
  const second = await save('second');

  await admin.query(`UPDATE public.nutrition_plans SET status = 'active',
    start_date = (now() AT TIME ZONE 'Europe/Istanbul')::date - 1,
    active_from = (now() AT TIME ZONE 'Europe/Istanbul')::date - 1 WHERE id = $1`, [old.id]);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    SELECT user_id, id, start_date, 1, true FROM public.nutrition_plans WHERE id = $1`, [old.id]);

  const activations = await Promise.all([activate(first.id), activate(second.id)]);
  assert.deepEqual(activations.map(({ status }) => status), [200, 200]);
  const { rows: current } = await admin.query(
    "SELECT id, start_date::text FROM public.nutrition_plans WHERE user_id = $1 AND status = 'active'", [userId],
  );
  assert.equal(current.length, 1);
  const [active] = current;
  assert.ok([first.id, second.id].includes(active.id));

  const { rows: [history] } = await admin.query(
    `SELECT plan.status, plan.active_until::text, plan.start_date::text, check_in.check_date::text,
            check_in.followed_plan
     FROM public.nutrition_plans AS plan JOIN public.plan_check_ins AS check_in ON check_in.plan_id = plan.id
     WHERE plan.id = $1 AND plan.user_id = $2`, [old.id, userId],
  );
  assert.deepEqual(history, {
    status: 'archived', active_until: active.start_date, start_date: history.check_date,
    check_date: history.check_date, followed_plan: true,
  });
  assert.equal((await activate(old.id)).body.error.code, 'PLAN_NOT_SAVED');

  const replacement = await save('replacement');
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 1, false)`, [userId, active.id, active.start_date]);
  // A same-day check-in no longer blocks a switch: the replacement starts on the next day.
  const switched = await activate(replacement.id);
  assert.equal(switched.status, 200);
  const { rows: [{ next_day: nextDay }] } = await admin.query(
    'SELECT ($1::date + 1)::text AS next_day', [active.start_date],
  );
  assert.equal(switched.body.plan.activeFrom, nextDay);
  const { rows: [states] } = await admin.query(`SELECT
    (SELECT status FROM public.nutrition_plans WHERE id = $1) AS active,
    (SELECT active_until::text FROM public.nutrition_plans WHERE id = $1) AS active_until,
    (SELECT status FROM public.nutrition_plans WHERE id = $2) AS replacement,
    (SELECT plan_id::text FROM public.plan_check_ins WHERE user_id = $3 AND check_date = $4) AS checked_plan`,
  [active.id, replacement.id, userId, active.start_date]);
  assert.deepEqual(states, { active: 'archived', active_until: nextDay, replacement: 'active', checked_plan: active.id });

  // Renaming changes only the owner's title. Status, dates and recorded check-ins stay the same.
  const rename = (id, title, caller = alice) => fetch(`${base}/plans/${id}`, {
    method: 'PATCH', body: JSON.stringify({ title }),
    headers: { Authorization: `Bearer ${caller}`, 'Content-Type': 'application/json' },
  });
  assert.equal((await rename(replacement.id, 'Foreign title', bob)).status, 404);
  const renamed = await rename(replacement.id, '  Renamed active plan  ');
  assert.equal(renamed.status, 200);
  const { plan: renamedPlan } = await renamed.json();
  assert.equal(renamedPlan.title, 'Renamed active plan');
  assert.equal(renamedPlan.status, 'active');
  assert.equal(renamedPlan.activeFrom, nextDay);
  assert.equal((await rename(active.id, 'Archived plan, renamed')).status, 200);
  const { rows: titles } = await admin.query(
    'SELECT id::text, title, status FROM public.nutrition_plans WHERE id IN ($1, $2) ORDER BY id', [active.id, replacement.id],
  );
  assert.deepEqual(titles, [
    { id: active.id, title: 'Archived plan, renamed', status: 'archived' },
    { id: replacement.id, title: 'Renamed active plan', status: 'active' },
  ]);
  const { rowCount: checkIns } = await admin.query('SELECT 1 FROM public.plan_check_ins WHERE plan_id = $1', [active.id]);
  assert.equal(checkIns, 1);
  // Migration 002 frees only the title. Other published fields still require a new plan version.
  await assert.rejects(admin.query('UPDATE public.nutrition_plans SET version = 2 WHERE id = $1', [replacement.id]),
    { code: '23514', message: /new plan version/ });
  await assert.rejects(admin.query("UPDATE public.nutrition_plans SET status = 'saved' WHERE id = $1", [active.id]),
    { code: '23514' });

  const deleted = await fetch(`${base}/plans/${active.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${alice}` } });
  assert.equal(deleted.status, 200);
  const { rows: leftovers } = await admin.query(
    'SELECT 1 FROM public.plan_check_ins WHERE plan_id = $1 UNION ALL SELECT 1 FROM public.nutrition_plans WHERE id = $1',
    [active.id],
  );
  assert.deepEqual(leftovers, []);
});

test('G13 reads owned calendar history and repeats the original days without generating or storing new ones', async (t) => {
  const generateReply = t.mock.fn(() => assert.fail('A calendar read called AI'));
  const { alice, bob, admin, pool, base } = await accountFixture(t, 'g13', cleanUpCheckIns, { generateReply });

  async function bootstrap(caller) {
    const response = await fetch(base + '/auth/bootstrap', {
      method: 'POST', headers: { Authorization: `Bearer ${caller}` },
    });
    assert.equal(response.status, 200);
    return (await response.json()).userId;
  }

  async function storePlan(userId, key) {
    const body = payload(key);
    body.plan.days.find(({ dayNumber }) => dayNumber === 1).calorieTargetKcal = 2100.25;
    body.plan.days.find(({ dayNumber }) => dayNumber === 21).meals[0].title = 'Last cycle breakfast';
    return (await savePlan(pool, userId, readPlanSave(body))).plan.id;
  }

  async function publish(id, utcStart, end = null) {
    await admin.query(`UPDATE public.nutrition_plans
      SET status = CASE WHEN $3::date IS NULL THEN 'active' ELSE 'archived' END,
          start_date = ($2::timestamptz AT TIME ZONE 'Europe/Istanbul')::date,
          active_from = ($2::timestamptz AT TIME ZONE 'Europe/Istanbul')::date,
          active_until = $3 WHERE id = $1`, [id, utcStart, end]);
  }

  const ownerId = await bootstrap(alice);
  const otherId = await bootstrap(bob);
  const historical = await storePlan(ownerId, 'historical');
  const replacement = await storePlan(ownerId, 'replacement');
  await storePlan(ownerId, 'saved');
  const foreign = await storePlan(otherId, 'foreign');
  await publish(historical, '2025-12-31T21:00:00Z', '2026-02-13');
  await publish(replacement, '2026-02-12T21:00:00Z');
  await publish(foreign, '2025-12-31T20:59:59Z');
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, '2026-01-01', 1, true), ($1, $2, '2026-01-22', 1, false)`, [ownerId, historical]);

  const days = await calendar(base, alice, '2025-12-31', '2026-02-14');
  const byDate = new Map(days.map((day) => [day.date, day]));
  assert.equal(days.length, 46);
  assert.deepEqual(days[0], {
    date: '2025-12-31', planId: null, dayNumber: null, calorieTargetKcal: null,
    proteinTargetG: null, followedPlan: null, meals: [],
  });
  const first = byDate.get('2026-01-01');
  assert.deepEqual(first, {
    date: '2026-01-01', planId: historical, dayNumber: 1, calorieTargetKcal: 2100.25,
    proteinTargetG: null, followedPlan: true, meals: [
      { mealType: 'breakfast', title: 'Oat bowl', description: null, portionDescription: null,
        caloriesKcal: null, proteinG: null, carbsG: null, fatG: null },
      { mealType: 'snack', title: 'Apple', description: null, portionDescription: null,
        caloriesKcal: 0, proteinG: null, carbsG: null, fatG: null },
    ],
  });
  for (const [date, dayNumber, title] of [
    ['2026-01-21', 21, 'Last cycle breakfast'],
    ['2026-01-22', 1, 'Oat bowl'],
    ['2026-02-11', 21, 'Last cycle breakfast'],
    ['2026-02-12', 1, 'Oat bowl'],
  ]) {
    const day = byDate.get(date);
    assert.equal(day.planId, historical);
    assert.equal(day.dayNumber, dayNumber);
    assert.equal(day.meals[0].title, title);
  }
  assert.deepEqual(byDate.get('2026-01-22').meals, first.meals);
  assert.equal(byDate.get('2026-01-22').followedPlan, false);
  assert.equal(byDate.get('2026-02-12').followedPlan, null);
  assert.deepEqual(days.slice(-2).map(({ planId, dayNumber }) => [planId, dayNumber]), [
    [replacement, 1], [replacement, 2],
  ]);

  const [foreignDay] = await calendar(base, bob, '2026-01-01');
  assert.equal(foreignDay.planId, foreign);
  assert.equal(foreignDay.dayNumber, 2);
  assert.equal(foreignDay.followedPlan, null);
  assert.equal(generateReply.mock.callCount(), 0);
  const { rows: [counts] } = await admin.query(`SELECT count(DISTINCT day.id)::int AS days,
    count(meal.id)::int AS meals FROM public.plan_days AS day
    JOIN public.plan_meals AS meal ON meal.plan_day_id = day.id WHERE day.plan_id = $1`, [historical]);
  assert.deepEqual(counts, { days: 21, meals: 22 });
});

test('G13 calendar shows a replacement after HTTP activation and preserves the prior check-in', async (t) => {
  const { alice, admin, pool, base } = await accountFixture(t, 'g13-activation', cleanUpCheckIns);
  const post = (path) => fetch(base + path, { method: 'POST', headers: { Authorization: `Bearer ${alice}` } });

  const account = await post('/auth/bootstrap');
  assert.equal(account.status, 200);
  const { userId } = await account.json();
  const { plan: old } = await savePlan(pool, userId, readPlanSave(payload('old')));
  const { plan: replacement } = await savePlan(pool, userId, readPlanSave(payload('replacement')));

  const { rows: [{ priorDate, seededToday, throughDate }] } = await admin.query(`
    WITH seed AS (SELECT (statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date - 1 AS prior_date)
    UPDATE public.nutrition_plans SET status = 'active', start_date = seed.prior_date, active_from = seed.prior_date
    FROM seed WHERE id = $1
    RETURNING start_date::text AS "priorDate", (start_date + 1)::text AS "seededToday",
              (start_date + 2)::text AS "throughDate"`, [old.id]);
  await admin.query(`INSERT INTO public.plan_check_ins (user_id, plan_id, check_date, plan_day_number, followed_plan)
    VALUES ($1, $2, $3, 1, true)`, [userId, old.id, priorDate]);

  // Include tomorrow so a test that crosses Istanbul midnight can still compare the effective date.
  const before = await calendar(base, alice, priorDate, throughDate);
  const [previousDay] = before;
  assert.equal(previousDay.planId, old.id);
  assert.equal(previousDay.dayNumber, 1);
  assert.equal(previousDay.followedPlan, true);

  const activation = await post(`/plans/${replacement.id}/activate`);
  const activationBody = await activation.json();
  assert.equal(activation.status, 200, JSON.stringify(activationBody));
  const { activeFrom: effectiveDate } = activationBody.plan;
  const { rows: [{ today }] } = await admin.query(
    "SELECT (statement_timestamp() AT TIME ZONE 'Europe/Istanbul')::date::text AS today",
  );
  assert.ok([seededToday, today].includes(effectiveDate));
  assert.equal(before.find(({ date }) => date === effectiveDate)?.planId, old.id);

  const after = await calendar(base, alice, priorDate, throughDate);
  assert.deepEqual(after[0], previousDay);
  const effectiveDay = after.find(({ date }) => date === effectiveDate);
  assert.equal(effectiveDay?.planId, replacement.id);
  assert.equal(effectiveDay.dayNumber, 1);
  assert.equal(effectiveDay.followedPlan, null);
});

test('G18 previews and revisions use owned data and only explicit approval writes a plan', async (t) => {
  const inputs = [];
  const generated = payload('fixture').plan;
  const { alice, bob, admin, base } = await accountFixture(t, 'g18', undefined, {
    planProposals: {
      generate: async (input) => {
        inputs.push(input);
        const plan = input.currentPlan ?? {
          ...generated, days: generated.days.filter(({ dayNumber }) => input.requestedDays.includes(dayNumber)),
        };
        const days = input.currentPlan ? plan.days.map((day) => ({
          ...day, meals: day.meals.map((meal) => ({ ...meal, title: 'Revised oat bowl' })),
        })) : plan.days;
        return { plan: { ...plan, days }, excerptIds: [] };
      },
    },
  });

  async function post(caller, path, body = {}) {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { Authorization: `Bearer ${caller}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const { body: { userId } } = await post(alice, '/auth/bootstrap');
  const { body: { userId: otherId } } = await post(bob, '/auth/bootstrap');
  await admin.query("INSERT INTO public.user_profiles (user_id, goal_type) VALUES ($1, 'maintenance'), ($2, 'weight_loss')",
    [userId, otherId]);
  const planCount = async () => (await admin.query(
    'SELECT count(*)::int AS count FROM public.nutrition_plans WHERE user_id = ANY($1::bigint[])',
    [[userId, otherId]],
  )).rows[0].count;

  const preview = await post(alice, '/ai/plan-proposals');
  assert.equal(preview.status, 200, JSON.stringify(preview.body));
  const allDays = Array.from({ length: 21 }, (_, index) => index + 1);
  assert.deepEqual(preview.body.plan.days.map(({ dayNumber }) => dayNumber), allDays);
  // A new plan requests three seven-day chunks covering the full cycle.
  assert.deepEqual(inputs.map(({ requestedDays }) => requestedDays), [
    [1, 2, 3, 4, 5, 6, 7],
    [8, 9, 10, 11, 12, 13, 14],
    [15, 16, 17, 18, 19, 20, 21],
  ]);
  assert.ok(inputs.every(({ wellnessContext }) => wellnessContext.goalType === 'maintenance'));
  const previewCalls = inputs.length;
  assert.equal(await planCount(), 0);

  const saved = await post(alice, '/plans', { clientRequestId: 'explicit-approval', plan: preview.body.plan });
  assert.equal(saved.status, 201, JSON.stringify(saved.body));
  const planId = saved.body.plan.id;
  const revise = { planId, changeRequest: 'Review day two', dayNumbers: [2] };
  assert.equal((await post(bob, '/ai/plan-proposals', revise)).status, 404);
  assert.equal(inputs.length, previewCalls);
  const revision = await post(alice, '/ai/plan-proposals', revise);
  assert.equal(revision.status, 200, JSON.stringify(revision.body));
  assert.equal(inputs.length, previewCalls + 1);
  const revisionInput = inputs[previewCalls];
  // The provider receives only the targeted day from the owned plan.
  assert.deepEqual(revisionInput.requestedDays, [2]);
  assert.deepEqual(revisionInput.currentPlan.days, [preview.body.plan.days[1]]);
  assert.deepEqual(revision.body.plan, {
    ...preview.body.plan,
    days: preview.body.plan.days.map((day) => day.dayNumber === 2 ? {
      ...day, meals: day.meals.map((meal) => ({ ...meal, title: 'Revised oat bowl' })),
    } : day),
  });
  assert.equal(await planCount(), 1);
  const stored = await fetch(base + '/plans/' + planId, { headers: { Authorization: `Bearer ${alice}` } });
  assert.equal(stored.status, 200);
  const { plan: persisted } = await stored.json();
  assert.equal(persisted.title, preview.body.plan.title);
  assert.deepEqual(persisted.days, preview.body.plan.days);
});

test('G20 lists owned plan states and reads archived details without exposing foreign plans', async (t) => {
  const { alice, bob, base } = await accountFixture(t, 'g20');

  async function request(caller, path, method = 'GET', data) {
    const headers = { Authorization: `Bearer ${caller}` };
    if (data) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(data) });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, body: await response.json() };
  }

  async function save(caller, key) {
    const { status, body } = await request(caller, '/plans', 'POST', payload(key));
    assert.equal(status, 201);
    return body.plan;
  }

  await request(alice, '/auth/bootstrap', 'POST');
  await request(bob, '/auth/bootstrap', 'POST');
  const archived = await save(alice, 'archive');
  assert.equal((await request(alice, `/plans/${archived.id}/activate`, 'POST')).status, 200);
  const foreign = await save(bob, 'private');
  const active = await save(alice, 'active');
  assert.equal((await request(alice, `/plans/${active.id}/activate`, 'POST')).status, 200);
  const saved = [];
  for (let index = 0; index < 24; index += 1) saved.push(await save(alice, `saved-${index}`));

  const first = await request(alice, '/plans');
  assert.equal(first.status, 200);
  assert.deepEqual(first.body.plans.map(({ id }) => id), [...saved.toReversed().map(({ id }) => id), active.id]);
  assert.deepEqual(first.body.plans.slice(-2).map(({ status }) => status), ['saved', 'active']);
  assert.equal(first.body.nextBeforeId, active.id);
  const older = await request(alice, `/plans?beforeId=${first.body.nextBeforeId}`);
  assert.equal(older.status, 200);
  assert.deepEqual(older.body.plans.map(({ id, status }) => ({ id, status })), [{ id: archived.id, status: 'archived' }]);
  assert.equal(older.body.nextBeforeId, null);
  assert.equal((await request(bob, '/plans')).body.plans[0].id, foreign.id);

  const detail = await request(alice, `/plans/${archived.id}`);
  assert.equal(detail.status, 200);
  const { days, activeUntil, status } = detail.body.plan;
  assert.equal(status, 'archived');
  assert.match(activeUntil, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(days.map(({ dayNumber }) => dayNumber), Array.from({ length: 21 }, (_, index) => index + 1));
  assert.deepEqual(days[0].meals.map(({ title, caloriesKcal }) => ({ title, caloriesKcal })), [
    { title: 'Oat bowl', caloriesKcal: null }, { title: 'Apple', caloriesKcal: 0 },
  ]);

  for (const path of [`/plans/${foreign.id}`, '/plans/9223372036854775807']) {
    const missing = await request(alice, path);
    assert.equal(missing.status, 404);
    assert.equal(missing.body.error.code, 'NOT_FOUND');
  }
});

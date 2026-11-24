/**
 * Pending Revision 2 acceptance scenarios. See docs/diagrams/test_specifications.md
 * for the required integration harness and provisional endpoint bindings.
 */

const localToday = '2026-11-19';
const localYesterday = '2026-11-18';
const testClock = '2026-11-18T21:30:00Z';
const dateZone = 'Europe/Istanbul';
const profile = {
  birthDate: '2001-11-19',
  heightCm: 180,
  sexForCalculation: 'male',
  activityLevel: 'moderately_active',
  dietaryPreferences: { exclusions: ['peanuts'] },
};
const metrics = { bmi: 24.69, bmrKcalPerDay: 1805 };
const activeGoal = { goalType: 'weight_loss', targetWeightKg: 75 };
const cycleDays = Array.from({ length: 21 }, (_, index) => index + 1);

const routes = {
  bootstrap: '/api/v1/auth/bootstrap',
  profile: '/api/v1/profile',
  metrics: '/api/v1/metrics',
  weightGoal: '/api/v1/profile/goal',
  weights: '/api/v1/weights',
  checkIn: '/api/v1/check-ins/today',
  checkInHistory: '/api/v1/check-ins',
  progress: '/api/v1/progress',
  proposal: '/api/v1/nutrition/plans/proposals',
  plans: '/api/v1/nutrition/plans',
  activate: '/api/v1/nutrition/plans/:planId/activate',
  calendar: '/api/v1/nutrition/calendar',
  messages: '/api/v1/ai/conversations/:conversationId/messages',
};

let api;
let harness;
let fixtures;

beforeEach(async () => {
  api = globalThis.apiClient;
  harness = globalThis.requirementsHarness;
  if (!api || !harness) {
    throw new Error('Configure the implementation-backed harness in docs/diagrams/test_specifications.md');
  }
  const id = expect.getState().currentTestName.match(/FT-\d{2}/)[0];
  fixtures = await harness.resetAndSeed(id, { now: testClock, timeZone: dateZone });
});

describe('Healthora Revision 2 functional requirements', () => {
  // US-01 / UC-01
  test('FT-01: Account & Authentication', async () => {
    const registered = await harness.firebase.register(fixtures.credentials);
    expect(registered.idToken).toEqual(expect.any(String));

    const initial = await api.post(routes.bootstrap, {}, { idToken: registered.idToken });
    expect([200, 201]).toContain(initial.status);
    expect(initial.body.userId).toMatch(/^\d+$/);
    expect(await harness.readAppUsers(registered.uid)).toEqual([
      expect.objectContaining({ id: initial.body.userId, firebaseUid: registered.uid }),
    ]);

    await harness.firebase.signOut();
    const loggedIn = await harness.firebase.signIn(fixtures.credentials);
    expect(loggedIn.uid).toBe(registered.uid);
    const restored = await api.post(routes.bootstrap, {}, { idToken: loggedIn.idToken });
    expect(restored.status).toBe(200);
    expect(restored.body.userId).toBe(initial.body.userId);

    const protectedRequest = await api.get(routes.profile, { idToken: loggedIn.idToken });
    expect(protectedRequest.status).toBe(200);
    await harness.firebase.signOut();
    expect(await harness.firebase.currentSession()).toBeNull();
    for (const idToken of [null, 'invalid-firebase-token']) {
      const rejected = await api.get(routes.profile, { idToken });
      expect(rejected.status).toBe(401);
    }
    expect(await harness.readAppUsers(registered.uid)).toHaveLength(1);
  });

  // US-02 / UC-02
  test('FT-02: Health Profile', async () => {
    const absent = await api.get(routes.profile);
    expect(absent.status).toBe(200);
    expect(absent.body).toMatchObject({ profile: null, onboardingComplete: false });
    expect(await harness.readProfile()).toBeNull();

    const partialProfile = {
      birthDate: profile.birthDate,
      heightCm: profile.heightCm,
      sexForCalculation: profile.sexForCalculation,
    };
    const created = await api.put(routes.profile, partialProfile);
    expect([200, 201]).toContain(created.status);
    expect(await harness.readProfile()).toMatchObject({
      ...partialProfile,
      activityLevel: null,
      dietaryPreferences: null,
    });

    const updated = await api.put(routes.profile, { ...profile, heightCm: 181 });
    expect(updated.status).toBe(200);
    const reloaded = await api.get(routes.profile);
    expect(reloaded.status).toBe(200);
    expect(reloaded.body.profile).toMatchObject({ ...profile, heightCm: 181 });
    expect(await harness.readProfile()).toMatchObject({ ...profile, heightCm: 181 });
  });

  // US-03 / UC-03
  test('FT-03: Metabolic Metrics', async () => {
    const incomplete = await api.get(routes.metrics);
    expect(incomplete.status).toBe(200);
    expect(incomplete.body).toMatchObject({ bmi: null, bmrKcalPerDay: null });

    const updated = await api.put(routes.profile, profile);
    expect(updated.status).toBe(200);
    const current = await api.get(routes.metrics);
    expect(current.status).toBe(200);
    expect(current.body.bmi).toBeCloseTo(metrics.bmi, 2);
    expect(current.body.bmrKcalPerDay).toBe(metrics.bmrKcalPerDay);

    const nextWeight = { weightKg: 81, measuredAt: testClock };
    const measurement = await api.post(routes.weights, nextWeight);
    expect(measurement.status).toBe(201);
    const recalculated = await api.get(routes.metrics);
    expect(recalculated.status).toBe(200);
    expect(recalculated.body.bmi).toBeCloseTo(25, 2);
    expect(recalculated.body.bmrKcalPerDay).toBe(1815);
  });

  // US-04 / UC-04
  test('FT-04: Weight Goal', async () => {
    const setGoal = await api.put(routes.weightGoal, activeGoal);
    expect(setGoal.status).toBe(200);
    const initialGoal = await harness.readProfile();
    expect(initialGoal).toMatchObject({ ...activeGoal, goalStartWeightKg: 80 });
    expect(Date.parse(initialGoal.goalStartedAt)).toBe(Date.parse(testClock));

    const newerWeight = await api.post(routes.weights, { weightKg: 79.8, measuredAt: testClock });
    expect(newerWeight.status).toBe(201);

    const updateTime = '2026-11-18T21:35:00Z';
    await harness.setClock(updateTime);
    const changedGoal = { goalType: 'maintenance', targetWeightKg: 80 };
    const changed = await api.put(routes.weightGoal, changedGoal);
    expect(changed.status).toBe(200);
    const storedGoal = await harness.readProfile();
    expect(storedGoal).toMatchObject({ ...changedGoal, goalStartWeightKg: 79.8 });
    expect(Date.parse(storedGoal.goalStartedAt)).toBe(Date.parse(updateTime));

    const routineTime = '2026-11-18T21:40:00Z';
    await harness.setClock(routineTime);
    const measured = await api.post(routes.weights, { weightKg: 79.5, measuredAt: routineTime });
    expect(measured.status).toBe(201);
    expect(await harness.readProfile()).toMatchObject({
      ...changedGoal,
      goalStartedAt: storedGoal.goalStartedAt,
      goalStartWeightKg: storedGoal.goalStartWeightKg,
    });
  });

  // US-05 / UC-05
  test('FT-05: Weight History, Daily Adherence Check-in & Dynamic Streak', async () => {
    const measurements = [
      { weightKg: 80, measuredAt: '2026-11-18T21:05:00Z' },
      { weightKg: 79.8, measuredAt: '2026-11-18T21:20:00Z' },
    ];
    for (const measurement of [...measurements].reverse()) {
      const recorded = await api.post(routes.weights, measurement);
      expect(recorded.status).toBe(201);
    }
    const weights = await api.get(routes.weights);
    expect(weights.status).toBe(200);
    expect(weights.body.measurements.map(({ weightKg, measuredAt }) => [weightKg, Date.parse(measuredAt)]))
      .toEqual(measurements.map(({ weightKg, measuredAt }) => [weightKg, Date.parse(measuredAt)]));

    const unanswered = await api.get(routes.progress);
    expect(unanswered.status).toBe(200);
    expect(unanswered.body).toMatchObject({
      checkDate: localToday, todayStatus: 'unanswered', streakCount: 2,
    });
    const before = await harness.readCheckIns();
    expect(before.map(({ checkDate, planId, followedPlan }) => [checkDate, planId, followedPlan]))
      .toEqual([
        ['2026-11-17', fixtures.archivedPlanId, true],
        [localYesterday, fixtures.activePlanId, true],
      ]);
    const historyPath = `${routes.checkInHistory}?from=${localYesterday}&to=${localToday}`;
    const history = await api.get(historyPath);
    expect(history.status).toBe(200);
    expect(history.body.checkIns).toMatchObject([
      { checkDate: localYesterday, planId: fixtures.activePlanId, followedPlan: true },
      { checkDate: localToday, planId: null, planDayNumber: null, followedPlan: null },
    ]);

    const previousDay = await api.put(routes.checkIn, { checkDate: localYesterday, followedPlan: false });
    expect(previousDay.status).toBe(422);

    for (const [followedPlan, streakCount] of [[true, 3], [false, 0]]) {
      const saved = await api.put(routes.checkIn, { followedPlan });
      expect(saved.status).toBe(200);
      const checkIns = await harness.readCheckIns();
      expect(checkIns.slice(0, -1)).toEqual(before);
      expect(checkIns.filter(({ checkDate }) => checkDate === localToday)).toEqual([
        expect.objectContaining({ planId: fixtures.activePlanId, planDayNumber: 2, followedPlan }),
      ]);
      const updatedHistory = await api.get(historyPath);
      expect(updatedHistory.status).toBe(200);
      expect(updatedHistory.body.checkIns[1]).toEqual({
        checkDate: localToday, planId: fixtures.activePlanId, planDayNumber: 2, followedPlan,
      });
      const progress = await api.get(routes.progress);
      expect(progress.status).toBe(200);
      expect(progress.body).toMatchObject({
        checkDate: localToday,
        todayStatus: followedPlan ? 'yes' : 'no',
        streakCount,
      });
    }
  });

  // US-06 / UC-06
  test('FT-06: 21-Day Cyclic Diet Plan Generation & Management', async () => {
    const existing = await harness.readPlans();
    await harness.ai.setNextResult('invalidPlan');
    const invalid = await api.post(routes.proposal, {});
    expect(invalid.status).toBe(502);
    expect(await harness.readPlans()).toEqual(existing);

    const preview = await api.post(routes.proposal, {});
    expect(preview.status).toBe(200);
    const { proposal } = preview.body;
    expect(proposal.repeatMode).toBe('cycle_21');
    expect(proposal.days.map(({ dayNumber }) => dayNumber)).toEqual(cycleDays);
    for (const day of proposal.days) {
      expect(day.meals.length).toBeGreaterThan(0);
    }
    const missingNutrients = { calories: null, proteinG: null, carbsG: null, fatG: null };
    expect(proposal.days[0].meals[0]).toMatchObject(missingNutrients);
    const generationContext = {
      bmrKcalPerDay: metrics.bmrKcalPerDay,
      activityLevel: profile.activityLevel,
      dietaryPreferences: profile.dietaryPreferences,
      goal: activeGoal,
    };
    expect((await harness.ai.lastInvocation()).context).toMatchObject(generationContext);
    expect(await harness.readPlans()).toEqual(existing);

    const newerWeight = await api.post(routes.weights, { weightKg: 81, measuredAt: testClock });
    expect(newerWeight.status).toBe(201);
    const current = await api.get(routes.metrics);
    expect(current.status).toBe(200);
    expect(current.body.bmrKcalPerDay).toBe(1815);

    const approved = { proposal, clientRequestId: 'ft-06-save-01' };
    await harness.failNextPlanWrite('save');
    const failedSave = await api.post(routes.plans, approved);
    expect(failedSave.status).toBeGreaterThanOrEqual(500);
    expect(await harness.readPlans()).toEqual(existing);

    const saved = await api.post(routes.plans, approved);
    expect(saved.status).toBe(201);
    const { planId } = saved.body;
    expect(planId).toMatch(/^\d+$/);
    const plansAfterSave = await harness.readPlans();
    const stored = plansAfterSave.find(({ id }) => id === planId);
    expect(stored).toMatchObject({
      status: 'saved',
      repeatMode: 'cycle_21',
      clientRequestId: approved.clientRequestId,
      generationContext,
      days: proposal.days,
    });
    expect(stored.days[0].meals[0]).toMatchObject(missingNutrients);
    expect(plansAfterSave).toHaveLength(existing.length + 1);
    const retry = await api.post(routes.plans, approved);
    expect([200, 201]).toContain(retry.status);
    expect(retry.body.planId).toBe(planId);
    expect(await harness.readPlans()).toEqual(plansAfterSave);

    const activation = routes.activate.replace(':planId', planId);
    await harness.failNextPlanWrite('activate');
    const failedActivation = await api.post(activation, {});
    expect(failedActivation.status).toBeGreaterThanOrEqual(500);
    expect(await harness.readPlans()).toEqual(plansAfterSave);

    const history = await harness.readCheckIns();
    const activated = await api.post(activation, {});
    expect(activated.status).toBe(200);
    const plansAfterActivation = await harness.readPlans();
    expect(plansAfterActivation.filter(({ status }) => status === 'active')).toEqual([
      expect.objectContaining({ id: planId, startDate: localToday, activeFrom: localToday }),
    ]);
    expect(plansAfterActivation).toContainEqual(expect.objectContaining({
      id: fixtures.activePlanId, status: 'archived', activeUntil: localToday,
    }));
    expect(await harness.readCheckIns()).toEqual(history);

    for (const followedPlan of [true, false]) {
      const checkIn = await api.put(routes.checkIn, { followedPlan });
      expect(checkIn.status).toBe(200);
      const checkIns = await harness.readCheckIns();
      const alternative = routes.activate.replace(':planId', fixtures.otherSavedPlanId);
      const blocked = await api.post(alternative, {});
      expect(blocked.status).toBe(409);
      expect(await harness.readPlans()).toEqual(plansAfterActivation);
      expect(await harness.readCheckIns()).toEqual(checkIns);
    }
  });

  // US-07 / UC-07
  test('FT-07: Cyclic Diet Calendar', async () => {
    const cases = [
      ['2026-10-01', 1, fixtures.dayOneMeals],
      ['2026-10-21', 21, fixtures.dayTwentyOneMeals],
      ['2026-10-22', 1, fixtures.dayOneMeals],
    ];
    for (const [date, dayNumber, meals] of cases) {
      const result = await api.get(routes.calendar, { query: { date } });
      expect(result.status).toBe(200);
      expect(result.body).toMatchObject({ planId: fixtures.archivedPlanId, dayNumber });
      expect(result.body.meals).toEqual(meals);
    }
    const replacement = await api.get(routes.calendar, { query: { date: '2026-10-23' } });
    expect(replacement.status).toBe(200);
    expect(replacement.body).toMatchObject({ planId: fixtures.activePlanId, dayNumber: 1 });
  });

  // US-08 / UC-08
  test('FT-08: Transient Blood-Test PDF Interpretation', async () => {
    const route = routes.messages.replace(':conversationId', fixtures.conversationId);
    const before = await harness.readMessages(fixtures.conversationId);
    // The PDF is attached to the user's message. Nothing is generated until the message is sent.
    const message = { content: 'Which foods could help with my results?', requestId: 'ft-08-pdf-01', locale: 'en' };
    const response = await api.post(route, { ...message, file: fixtures.syntheticPdf }, { multipart: true });
    expect(response.status).toBe(201);
    const invocation = await harness.ai.lastInvocation();
    expect(invocation.context.labResults).toEqual(fixtures.labResults);
    const { userMessage, assistantMessage } = response.body;
    expect(userMessage.content).toBe(message.content);
    const disclaimer = "I'm not a doctor. Please consult a qualified healthcare professional regarding your lab results.";
    expect(assistantMessage.content.endsWith(disclaimer)).toBe(true);
    const messages = await harness.readMessages(fixtures.conversationId);
    expect(messages.slice(0, -2)).toEqual(before);
    expect(messages.slice(-2).map(({ role }) => role)).toEqual(['user', 'assistant']);
    expect(JSON.stringify(messages)).not.toContain(fixtures.extractionMarker);
    expect(await harness.readPdfProcessing()).toMatchObject({
      extractedTextObserved: true,
      backend: { pdfCopies: 0, extractedTextCopies: 0 },
      upstream: { pdfCopies: 0, extractedTextCopies: 0 },
    });

    await harness.ai.setNextResult('unavailable');
    const failure = await api.post(route, { ...message, requestId: 'ft-08-pdf-02', file: fixtures.syntheticPdf }, { multipart: true });
    expect(failure.status).toBe(502);
    expect(JSON.stringify(await harness.readMessages(fixtures.conversationId))).not.toContain(fixtures.extractionMarker);
    expect(await harness.readPdfProcessing()).toMatchObject({
      extractedTextObserved: true,
      backend: { pdfCopies: 0, extractedTextCopies: 0 },
      upstream: { pdfCopies: 0, extractedTextCopies: 0 },
    });
  });

  // US-09 / UC-09
  test('FT-09: Conversational Wellness & Nutrition Assistant', async () => {
    const route = routes.messages.replace(':conversationId', fixtures.conversationId);
    const before = await harness.readMessages(fixtures.conversationId);
    const message = { message: 'Suggest an afternoon snack', requestId: 'ft-09-chat-01' };
    const sent = await api.post(route, message);
    expect(sent.status).toBe(200);
    expect(sent.body.reply.trim().length).toBeGreaterThan(0);
    const invocation = await harness.ai.lastInvocation();
    expect(invocation.context).toMatchObject({
      profile,
      metrics: { bmrKcalPerDay: metrics.bmrKcalPerDay },
      goal: activeGoal,
      activePlan: {
        planId: fixtures.activePlanId,
        repeatMode: 'cycle_21',
        currentDay: { meals: expect.arrayContaining([expect.objectContaining({ title: fixtures.activePlanMealTitle })]) },
      },
      history: expect.arrayContaining([expect.objectContaining({ content: before.at(-1).content })]),
    });
    expect(invocation.context.metrics.bmi).toBeCloseTo(metrics.bmi, 2);

    const history = await harness.readMessages(fixtures.conversationId);
    expect(history.slice(0, -2)).toEqual(before);
    const [userMessage, reply] = history.slice(-2);
    expect(userMessage).toMatchObject({
      role: 'user', content: message.message, requestId: message.requestId,
    });
    expect(userMessage.sequenceNumber).toBeGreaterThan(before.at(-1).sequenceNumber);
    expect(reply).toMatchObject({
      role: 'assistant', content: sent.body.reply, requestId: message.requestId,
      sourceReferences: fixtures.sourceReferences,
    });
    expect(reply.sequenceNumber).toBeGreaterThan(userMessage.sequenceNumber);

    for (const [outcome, status] of [['unavailable', 502], ['timeout', 504]]) {
      await harness.ai.setNextResult(outcome);
      const request = { message: message.message, requestId: 'ft-09-' + outcome };
      const visible = await harness.chat.send(fixtures.conversationId, request);
      expect(visible).toMatchObject({
        status, retryable: true, conversationId: fixtures.conversationId,
        visibleMessages: expect.arrayContaining([expect.objectContaining({ content: sent.body.reply })]),
      });
      expect(visible.errorMessage.trim().length).toBeGreaterThan(0);
      const recovered = await harness.chat.retry(fixtures.conversationId, request.requestId);
      expect(recovered).toMatchObject({ status: 200, retryable: false });
      const persisted = await harness.readMessages(fixtures.conversationId);
      const retriedMessages = persisted.filter(({ requestId }) => requestId === request.requestId);
      expect(retriedMessages.map(({ role }) => role)).toEqual(['user', 'assistant']);
      expect(retriedMessages[1].status).toBe('completed');
    }
  });
});

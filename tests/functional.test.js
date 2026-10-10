/**
 * Healthora - Requirements Functional Tests
 * Note: These tests are authored as part of the TDD requirement specification phase.
 * They require the implementation-backed Jest harness in docs/test_specifications.md.
 * No backend or test runner is supplied in this requirements-only repository.
 */

describe('Healthora Functional Test Suite (TDD - Specifications)', () => {
  beforeEach(async () => {
    if (!global.apiClient || !global.requirementsHarness) {
      throw new Error('Configure the implementation-backed requirements harness described in docs/test_specifications.md');
    }
    await global.requirementsHarness.resetAndSeed(expect.getState().currentTestName.match(/FT-\d{2}/)[0]);
  });

  // FT-01 (US-01)
  test('FT-01: Should register a new user successfully with valid credentials', async () => {
    const payload = { email: 'testuser@healthora.com', password: 'SecurePass123!' };
    
    // Exercise the real registration endpoint through the configured client.
    const response = await global.apiClient?.post('/api/auth/register', payload);
    
    expect(response?.status).toBe(201);
    expect(response?.body).toHaveProperty('userId');
    expect(response?.body).toHaveProperty('token');
  });

  // FT-02 (US-02)
  test('FT-02: Should update user physical profile attributes', async () => {
    const profileUpdate = {
      age: 25,
      heightCm: 180,
      weightKg: 75,
      gender: 'male',
      activityLevel: 'moderately_active'
    };

    const response = await global.apiClient?.put('/api/users/profile', profileUpdate);
    expect(response?.status).toBe(200);
    expect(response?.body).toMatchObject(profileUpdate);
  });

  // FT-03 (US-03)
  test('FT-03: Should correctly compute BMI and BMR based on physical metrics', () => {
    // Expected calculation logic test:
    // BMI = weight (kg) / (height (m) ^ 2) -> 80 / (1.80 * 1.80) = 24.69
    const metricsService = global.requirementsHarness.metricsService;

    const bmi = metricsService.calculateBMI(80, 180);
    expect(bmi).toBeCloseTo(24.69, 2);
    expect(metricsService.calculateBMR(80, 180, 25, 'male')).toBe(1805);
    expect(metricsService.classifyBMI(bmi)).toBe('Normal');
  });

  // FT-04 (US-04)
  test('FT-04: Should adjust daily calorie target according to selected weight goal', () => {
    const calorieCalculator = global.requirementsHarness.calorieCalculator;

    // FT-04 fixture: mild loss adjustment of -300 kcal/day
    const targetCalories = calorieCalculator.calculateTarget(2400, 'weight_loss_mild');
    expect(targetCalories).toBe(2100);
  });

  // FT-05 (US-05)
  test('FT-05: Should increment active tracking streak on daily log submission', async () => {
    const response = await global.apiClient?.post('/api/progress/log-weight', { weightKg: 77.5, date: '2026-10-02' });
    expect(response?.status).toBe(200);
    expect(response?.body?.streakCount).toBe(5);
    expect(response?.body?.lastLogDate).toBe('2026-10-02');
  });

  // FT-06 (US-06)
  test('FT-06: Should log meal item and calculate remaining daily calories', async () => {
    const mealPayload = {
      mealType: 'lunch',
      name: 'Oatmeal & Milk',
      date: '2026-10-02',
      quantity: 1,
      portionUnit: 'serving',
      calories: 450,
      protein: 12,
      carbs: 60,
      fat: 6
    };

    const response = await global.apiClient?.post('/api/nutrition/meals', mealPayload);
    expect(response?.status).toBe(201);
    expect(response?.body?.consumedCaloriesToday).toBe(450);
    expect(response?.body?.remainingCaloriesToday).toBe(1550);
  });

  // FT-07 (US-07)
  test('FT-07: Should retrieve calendar-based meal history for a specific past date', async () => {
    const targetDate = '2026-10-01';
    const response = await global.apiClient?.get(`/api/nutrition/calendar?date=${targetDate}`);

    expect(response?.status).toBe(200);
    expect(response?.body?.meals).toEqual([global.requirementsHarness.fixtures.historicalMeal]);
    expect(response?.body?.totals).toEqual({ calories: 450, protein: 12, carbs: 60, fat: 6 });
  });

  // FT-08 (US-08)
  test('FT-08: Should flag blood test biomarker as LOW/NORMAL/HIGH based on reference range', async () => {
    const bloodEntry = {
      marker: 'Vitamin D (25-OH)',
      value: 14, // LOW against the configured test fixture, not clinical advice
      unit: 'ng/mL',
      testDate: '2026-09-15'
    };

    const response = await global.apiClient?.post('/api/health-metrics/blood-tests', bloodEntry);
    expect(response?.status).toBe(201);
    expect(response?.body?.flag).toBe('LOW');
  });

  // FT-09 (US-09)
  test('FT-09: Should provide informational explanation with non-diagnostic disclaimer', async () => {
    const testId = 'test_sample_123';
    const response = await global.apiClient?.get(`/api/health-metrics/blood-tests/${testId}/insight`);

    expect(response?.status).toBe(200);
    expect(response?.body?.insightText).toEqual(expect.any(String));
    expect(response.body.insightText.trim().length).toBeGreaterThan(0);
    // Non-diagnostic compliance check
    expect(response?.body?.disclaimer).toMatch(/does not provide medical diagnoses/i);
    expect(response?.body?.disclaimer).toMatch(/consult a physician|professional medical advice/i);
  });

  // FT-10 (US-10)
  test('FT-10: Should contextualize AI chat prompt with user nutrition remaining limits', async () => {
    const chatPayload = {
      message: 'Suggest an afternoon snack'
    };

    const response = await global.apiClient?.post('/api/ai/assistant/chat', chatPayload);
    expect(response?.status).toBe(200);
    expect(response?.body?.reply).toEqual(expect.any(String));
    const invocation = await global.requirementsHarness.lastAssistantInvocation();
    expect(invocation.context).toMatchObject({ remainingCalories: 220, goal: 'weight_loss' });
    expect(response?.body?.recommendations.length).toBeGreaterThan(0);
    for (const recommendation of response.body.recommendations) {
      expect(recommendation.calories).toBeGreaterThan(0);
      expect(recommendation.calories).toBeLessThanOrEqual(220);
    }
  });
});

# Test Specifications: Functional & Non-Functional Tests

## 1. Functional Test Scenarios (1 per User Story)

### FT-01: User Registration with Valid Credentials (Maps to US-01)
* **Objective:** Verify that a new user can register successfully with valid credentials and receive an auth token/session.
* **Input:** `email: "testuser@healthora.com"`, `password: "SecurePass123!"`
* **Expected Outcome:** HTTP 201 Created response, user entity persisted, session/token returned.

### FT-02: Health Profile Update (Maps to US-02)
* **Objective:** Verify that an authenticated user can update biometric profile parameters.
* **Input:** `userId: "usr_101"`, `height: 180`, `weight: 75`, `age: 25`, `gender: "male"`, `activityLevel: "moderate"`
* **Expected Outcome:** HTTP 200 OK, database record updated with accurate fields.

### FT-03: BMI and BMR Computation Logic (Maps to US-03)
* **Objective:** Ensure automated metabolic calculations produce correct scientific values.
* **Formula Check:** Mifflin-St Jeor formula for BMR; Weight (kg) / Height (m)^2 for BMI.
* **Input:** Height: 180 cm, Weight: 80 kg, Age: 25, Gender: Male.
* **Expected Outcome:** BMI ≈ 24.69 ("Normal"), BMR ≈ 1805 kcal/day.

### FT-04: Daily Caloric Target Allocation for Weight Goal (Maps to US-04)
* **Objective:** Validate that selecting a weight loss/gain goal adjusts maintenance calories accordingly.
* **Input:** Maintenance calories: 2400 kcal, Goal: "weight_loss_mild" (-300 kcal/day).
* **Expected Outcome:** Computed target daily calories equals 2100 kcal.

### FT-05: Tracking Streak Counter Increment (Maps to US-05)
* **Objective:** Verify consecutive day logging updates user streak count properly.
* **Input:** Previous log date: Yesterday, Current streak: 4, New log date: Today.
* **Expected Outcome:** Streak increments to 5; progress timestamp updated.

### FT-06: Meal and Calorie Consumption Logging (Maps to US-06)
* **Objective:** Ensure adding a meal entry updates consumed calories and adjusts remaining allowance.
* **Input:** Target: 2000 kcal, Meal: Lunch (Oatmeal & Milk, 450 kcal).
* **Expected Outcome:** Daily consumed calories = 450 kcal, Daily remaining = 1550 kcal.

### FT-07: Calendar Dietary Retrieval by Date (Maps to US-07)
* **Objective:** Verify that historical nutrition queries fetch exactly the meals logged on that date.
* **Input:** `userId: "usr_101"`, `date: "2026-10-01"`
* **Expected Outcome:** HTTP 200 OK, returns JSON array of meals logged exclusively on 2026-10-01 with aggregate macro summaries.

### FT-08: Manual Blood Test Biomarker Entry & Flagging (Maps to US-08)
* **Objective:** Verify biomarker input is saved and categorized as low, normal, or high according to clinical reference ranges.
* **Input:** Biomarker: "Vitamin D (25-OH)", Value: 14 ng/mL (Reference: 30-100 ng/mL).
* **Expected Outcome:** HTTP 201 Created, record flagged with status: "LOW".

### FT-09: Biomarker Overview Generation & Mandatory Disclaimer (Maps to US-09)
* **Objective:** Verify that AI/system-generated summaries of lab markers always append a non-diagnostic disclaimer.
* **Input:** Biomarker summary query for "Vitamin D: LOW".
* **Expected Outcome:** Informational response is returned AND includes the explicit legal/medical disclaimer stating the app does not provide medical diagnoses.

### FT-10: Context-Aware Assistant Recommendations (Maps to US-10)
* **Objective:** Verify assistant prompt builds upon remaining daily calorie limit and user dietary parameters.
* **Input:** Query: "Suggest an afternoon snack", Context: `remainingCalories: 220`, `goal: "weight_loss"`.
* **Expected Outcome:** Prompt payload passes 220 kcal limit into context; generated response suggests foods under 220 kcal.

---

## 2. Non-Functional Test Scenarios

### NFT-01: Performance & Response Time (Latency)
* **Category:** Performance
* **Scenario:** Under standard network conditions, benchmark all primary REST API endpoints (`/api/meals`, `/api/profile`, `/api/metrics`).
* **Expected Threshold:** 95% of read/write requests must resolve in less than 300 ms (p95 < 300ms).

### NFT-02: Authentication & Authorization Security (RBAC & Isolation)
* **Category:** Security
* **Scenario:** User A attempts to access or modify blood test records or private logs belonging to User B by passing User B's ID directly in the request URL/payload.
* **Expected Outcome:** HTTP 403 Forbidden or 401 Unauthorized; strict isolation of health records across tenant IDs.

### NFT-03: Sensitive Health Data Sanitization
* **Category:** Privacy & Security
* **Scenario:** Transmit blood marker values and user biometrics. Inspect logs, error tracebacks, and application monitoring output.
* **Expected Outcome:** No personally identifiable health data (PHI) leaked in plain text server debug logs.

### NFT-04: AI Fallback & Graceful Degradation
* **Category:** Reliability / Resilience
* **Scenario:** The external AI/LLM service times out or returns HTTP 503 during a chat request or biomarker interpretation request.
* **Expected Outcome:** The web application displays a friendly fallback message ("AI assistant currently unavailable") without crashing or hanging the user interface.
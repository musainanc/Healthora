# Healthora - Software Requirements Definitions (User Stories & Acceptance Criteria)

**Course:** CMPE 331: Software Engineering Concepts  
**Document:** Requirements Definitions (Use Cases / User Stories)  
**Tracking Path:** `docs/user_stories.md`  

---

## Module 1: User Accounts & Health Profile (Auth & Profile)

### US-01: User Registration and Authentication
* **Description:** As a user, I want to register and log in using an email and password so that I can securely store and access my personal health data.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Successful Registration and Redirection**
    * *Given* the user is on the registration page,
    * *When* the user submits a valid email address and password,
    * *Then* the account should be created in the database, an active authenticated session should be established, and the user should be redirected to the profile setup screen.
  * **Scenario 2: Failed Login Attempt**
    * *Given* an unregistered user or an existing user entering invalid credentials,
    * *When* the user attempts to log in,
    * *Then* access must be denied and an appropriate error message should be displayed on the interface.

### US-02: Health Profile Setup and Management
* **Description:** As a user, I want to input and update my age, height, weight, gender, and activity level so that the system can calculate personalized caloric and metabolic metrics.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Updating Biometric Metrics**
    * *Given* the user is authenticated and on the profile settings screen,
    * *When* the user provides or updates their age, height, weight, gender, and activity level,
    * *Then* the data should be validated, updated in the user profile table, and a success confirmation should be displayed.

---

## Module 2: Metabolic Calculations & Weight Goals (Health Metrics & Goals)

### US-03: Automated BMI and BMR Calculation
* **Description:** As a user, I want the system to automatically compute my Body Mass Index (BMI) and Basal Metabolic Rate (BMR) based on my profile details so that I can understand my baseline health status.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Computing Metabolic Metrics**
    * *Given* the user has valid height, weight, age, and gender stored in their profile,
    * *When* the user navigates to the health metrics dashboard,
    * *Then* the system should compute BMI and BMR using standard formulas and display them along with classification categories (e.g., normal, overweight).

### US-04: Goal Setting and Caloric Target Estimation
* **Description:** As a user, I want to set a target weight and select a goal (weight loss, maintenance, or weight gain) so that I receive an estimated daily caloric target.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Setting Active Weight Goal**
    * *Given* the user is on the goal selection screen with an active BMR and activity level,
    * *When* the user sets a target weight and selects a goal strategy (lose, maintain, or gain weight),
    * *Then* the system should determine the required daily caloric intake and save it as the active daily target.

### US-05: Progress Monitoring and Habit Streaks
* **Description:** As a user, I want to track my historical weight trends and maintain a consistency streak so that I stay motivated toward achieving my goals.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Progress Charting and Streak Increment**
    * *Given* the user has submitted consecutive daily tracking entries,
    * *When* the user accesses the progress dashboard,
    * *Then* the application should render a historical progress graph and increment the active tracking streak counter.

---

## Module 3: Diet & Nutrition Tracking

### US-06: Meal and Calorie Consumption Logging
* **Description:** As a user, I want to record my daily meals (breakfast, lunch, dinner, snacks) with food items and quantities so that I can monitor my total caloric and macronutrient intake.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Adding a Meal Entry**
    * *Given* the user is on the daily food log interface,
    * *When* the user adds a meal item with specific portion sizes and calories,
    * *Then* the meal record should be saved, daily consumed calories should increase, and remaining daily calories should be recalculated.

### US-07: Calendar-Based Historical Nutrition Review
* **Description:** As a user, I want to view my dietary records on an interactive calendar so that I can review past intake patterns and adherence to targets.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Selecting Historical Calendar Date**
    * *Given* the user is on the calendar overview page,
    * *When* the user selects a specific past date,
    * *Then* the system should retrieve and display the meal breakdown, consumed calories, and macronutrient totals logged for that date.

---

## Module 4: Blood Test & Micronutrient Tracking

### US-08: Manual Blood Test Biomarker Entry & Categorization
* **Description:** As a user, I want to manually record specific biomarker measurements (e.g., Vitamin D, Iron, B12) from my lab reports so that I can keep track of micronutrient levels.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Categorizing Blood Marker by Reference Ranges**
    * *Given* the user is on the lab results entry form,
    * *When* the user inputs a biomarker name, test date, and numerical value,
    * *Then* the record should be saved and categorized against standard clinical reference intervals as LOW, NORMAL, or HIGH.

### US-09: AI-Assisted Biomarker Overview with Medical Disclaimer
* **Description:** As a user, I want to receive clear, non-diagnostic wellness insights regarding my recorded lab values so that I can better understand their general health significance.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Generating Educational Insight with Mandatory Disclaimer**
    * *Given* the user is viewing a recorded blood test entry,
    * *When* the user requests an informational summary,
    * *Then* the system should generate an educational wellness overview that includes an explicit non-diagnostic medical disclaimer stating it does not substitute professional medical advice.

---

## Module 5: AI Health Assistant & Context Management

### US-10: Context-Aware Health and Wellness Dialogue
* **Description:** As a user, I want to ask questions to a conversational AI assistant that takes into account my stored profile metrics and goals to receive relevant wellness suggestions.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Asking Nutrition Recommendation within Calorie Limit**
    * *Given* the user has active profile goals and a remaining daily caloric balance,
    * *When* the user asks a question such as "What can I eat for an afternoon snack?",
    * *Then* the assistant prompt should inject user context and return recommendations aligned with the remaining caloric allowance.

---

## Key Business Rules & Assumptions

1. **Metabolic Calculation Formulas:**
   * **BMI Formula:** $\text{Weight (kg)} / (\text{Height (m)})^2$
   * **BMR Formula:** Computed via the standard Mifflin-St Jeor Equation:
     * *Men:* $(10 \times \text{weight in kg}) + (6.25 \times \text{height in cm}) - (5 \times \text{age in years}) + 5$
     * *Women:* $(10 \times \text{weight in kg}) + (6.25 \times \text{height in cm}) - (5 \times \text{age in years}) - 161$
2. **Habit Streak Mechanics:**
   * Under the proposed report Section 12 date policy, a streak increments at most once per day by +1 when at least one log entry (meal or weight metric) is submitted on a qualifying calendar day. Missing a full calendar day resets the active streak to 0.
3. **Biomarker Reference Standards & Safety:**
   * Baseline reference intervals (e.g., Vitamin D: 30–100 ng/mL, Fasting Glucose: 70–99 mg/dL) are used purely for visual indicators (LOW / NORMAL / HIGH).
The requirements report is the canonical identifier and field/fixture baseline. US-01–US-10 map to UC-01–UC-10 and FT-01–FT-10 by numerical suffix; report Section 11 maps their FR/NFR coverage. Biomarker intervals above are acceptance examples, not approved clinical reference data.

# Healthora - Software Requirements Definitions (User Stories & Acceptance Criteria)

**Course:** CMPE 331: Software Engineering Concepts  
**Document:** Requirements Definitions (Use Cases / User Stories)  
**Tracking Path:** `docs/user_stories.md`  
**Baseline:** Revision 2

[Data model](../backend/DATA_MODEL.md) · [Decisions](../backend/DECISIONS.md) · [Scope](../backend/SCOPE.md) · [API contract](../backend/API_CONTRACT.md) · [AI contract](../backend/AI_CONTRACT.md)

---

## Module 1: User Accounts & Health Profile (Auth & Profile)

### US-01: Account & Authentication
* **Description:** As a user, I want to register, log in, verify my session, and log out so that I can securely access my Healthora account.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Registering or Logging In**
    * *Given* the user is on the registration or login screen,
    * *When* the user successfully registers or logs in with an email and password through Firebase Authentication,
    * *Then* Firebase should establish an authenticated session, and Healthora should resolve or create the corresponding `app_users` row using the verified `firebase_uid`.
  * **Scenario 2: Verifying the Session**
    * *Given* the client makes a protected request,
    * *When* the request includes a valid Firebase ID token,
    * *Then* the backend should verify the token, resolve the caller through `app_users.firebase_uid`, and enforce ownership for the requested data.
  * **Scenario 3: Logging Out**
    * *Given* the user is signed in,
    * *When* the user selects log out,
    * *Then* Healthora should sign out through Firebase Authentication and return the user to the signed-out view.
  * **Scenario 4: Denying Unauthenticated Access**
    * *Given* the client lacks a valid session,
    * *When* the client makes a protected request without a valid Firebase ID token,
    * *Then* the backend should return `401 Unauthorized`.

### US-02: Health Profile
* **Description:** As a user, I want to create, view, and update my physical profile and dietary preferences so that Healthora can personalize my metrics and plans.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Creating or Updating the Profile**
    * *Given* the user is authenticated,
    * *When* the user creates or updates their profile,
    * *Then* Healthora should validate and save the supplied `birth_date`, `height_cm`, `sex_for_calculation`, `activity_level`, and `dietary_preferences` in their `user_profiles` row, leaving missing values unset.
  * **Scenario 2: Viewing the Profile**
    * *Given* the user is authenticated,
    * *When* the user views their profile,
    * *Then* Healthora should display their saved profile or indicate that onboarding is incomplete if their profile is absent.

---

## Module 2: Metabolic Metrics, Weight Goals & Progress

### US-03: Metabolic Metrics
* **Description:** As a user, I want to view my current BMI and basal metabolic rate (BMR) so that I can understand my baseline metrics.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Calculating Current Metrics**
    * *Given* the user has the profile inputs and a weight measurement needed for the calculations,
    * *When* the user opens the metrics view,
    * *Then* Healthora should calculate and display BMI and Mifflin-St Jeor BMR on demand using the current profile and latest `weight_measurements` entry, with age derived from `birth_date`.

### US-04: Weight Goal
* **Description:** As a user, I want to set and update my active weight goal so that my plan can reflect whether I want to lose, maintain, or gain weight.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Setting or Changing the Active Goal**
    * *Given* the user is authenticated and has a profile,
    * *When* the user sets or changes their goal type and target weight,
    * *Then* Healthora should update `goal_type`, `target_weight_kg`, `goal_started_at`, and `goal_start_weight_kg` directly in `user_profiles`, using the latest measurement as the start weight when available.
  * **Scenario 2: Recording Weight During an Active Goal**
    * *Given* the user has an active weight goal,
    * *When* the user records a routine weight measurement,
    * *Then* Healthora should preserve the goal's start date and start weight.

### US-05: Weight History, Daily Adherence Check-in & Dynamic Streak
* **Description:** As a user, I want to optionally record my weight, review weight trends, and answer a daily plan check-in so that I can see my progress and adherence streak.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Recording a Weight Measurement**
    * *Given* the user chooses to record their weight,
    * *When* the user submits a positive weight with a current or historical measurement timestamp,
    * *Then* Healthora should add a `weight_measurements` entry even if measurements already exist on that day.
  * **Scenario 2: Viewing Weight Trends**
    * *Given* the user has recorded weight measurements,
    * *When* the user views their weight history,
    * *Then* Healthora should display the trend using their measurements in chronological order by measurement time.
  * **Scenario 3: Answering or Revising Today's Check-in**
    * *Given* the user has an active plan that applies today in `Europe/Istanbul`,
    * *When* the user answers "Did you follow your diet plan today?" or changes their answer,
    * *Then* Healthora should upsert one `plan_check_ins` row for the user and local date, tied to the applicable active plan and its cycle day, with Yes stored as `true` and No as `false`. A missing row means `unanswered`.
  * **Scenario 4: Reading the Adherence Streak**
    * *Given* the user's check-ins may span multiple plans,
    * *When* the user views their adherence streak,
    * *Then* Healthora should calculate it at read time from consecutive `true` check-ins, starting today if today's answer is Yes or yesterday if today is unanswered. It should stop at the first No or missing day, count across plan boundaries, and return `0` if today's answer is No.

---

## Module 3: 21-Day Diet Plans & Calendar

### US-06: 21-Day Cyclic Diet Plan Generation & Management
* **Description:** As a user, I want to request, review, save, activate, and archive AI-generated diet plans so that I can choose a plan tailored to my current needs.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Requesting and Reviewing a Proposal**
    * *Given* the user's computed BMR, activity level, active weight goal, and dietary preferences are available,
    * *When* the user requests a plan,
    * *Then* Healthora should use that context for AI generation, validate the proposal, and display a preview with exactly 21 numbered days and at least one planned meal per day. Meal nutrient values omitted by the AI remain `null`.
  * **Scenario 2: Saving an Approved Proposal**
    * *Given* the user is reviewing a validated proposal,
    * *When* the user explicitly approves it for saving,
    * *Then* Healthora should save it as `saved` in `nutrition_plans`, capture the inputs used to generate it in `generation_context`, and save `plan_days` 1 through 21 and their `plan_meals` in the same transaction. Retrying with the same `client_request_id` should resolve to the same plan.
  * **Scenario 3: Activating a Saved Plan**
    * *Given* the user has a saved plan and has yet to submit today's check-in,
    * *When* the user activates the saved plan,
    * *Then* Healthora should set its cycle start and effective start dates and make it the user's only `active` plan. If there is a previous active plan, Healthora should archive it in the same transaction, set `active_until` to the first local date on which it ceases to apply, and preserve its historical calendar and check-ins.
  * **Scenario 4: Switching After Today's Check-in**
    * *Given* the user has already answered today's check-in in `Europe/Istanbul` with either Yes or No,
    * *When* the user attempts to switch to another saved plan on the same local day,
    * *Then* Healthora should return `409 Conflict` and keep the current plan and check-in in place.
  * **Scenario 5: Archiving a Plan**
    * *Given* the user owns a plan eligible for archiving,
    * *When* the user chooses to archive it,
    * *Then* Healthora should set its status to `archived` and retain its planned content and any historical check-ins.

### US-07: Cyclic Diet Calendar
* **Description:** As a user, I want to select a date and see the meals planned for that day so that I can follow the program as it repeats.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Viewing the Planned Meals for a Date**
    * *Given* an active or formerly active plan applies to the selected date,
    * *When* the user selects that date in the `Europe/Istanbul` calendar,
    * *Then* Healthora should compute `dayNumber = (calendarDaysSinceStart % 21) + 1` from the plan's local `start_date` and display the planned meals for that cycle day.
  * **Scenario 2: Repeating or Replacing the Cycle**
    * *Given* the user's active plan reaches its 22nd calendar day,
    * *When* the user views that date or any later date for which the plan applies,
    * *Then* Healthora should reuse the original Day 1 on Day 22 and continue cycling through the same 21 stored days. The user can initiate replacement by explicitly requesting and activating a new plan at any point, such as calendar Day 10 or Day 50, subject to the check-in rule in US-06.

---

## Module 4: AI Assistant & Blood-Test PDF Interpretation

### US-08: Transient Blood-Test PDF Interpretation
* **Description:** As a user, I want to upload a blood-test PDF in the assistant chat so that I can receive an educational explanation of the report.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Interpreting a PDF in Chat**
    * *Given* the user is authenticated and has a blood-test PDF,
    * *When* the user uploads it in their assistant conversation,
    * *Then* the backend should extract text for interpretation within the request, and the LLM should return an educational, non-diagnostic explanation with an explicit disclaimer that it does not replace professional medical advice. Healthora should retain only the explanation as an assistant message in `ai_messages` within the user's `ai_conversations` thread.
  * **Scenario 2: Cleaning Up Temporary Files**
    * *Given* a temporary PDF copy was created during processing,
    * *When* processing succeeds or fails,
    * *Then* the backend and external AI service should immediately delete any temporary PDF copies they hold and discard temporary extraction data.

### US-09: Conversational Wellness & Nutrition Assistant
* **Description:** As a user, I want to ask wellness, nutrition, and diet questions in ongoing conversation threads so that I can get guidance relevant to my circumstances.
* **Acceptance Criteria (BDD):**
  * **Scenario 1: Asking a Context-Aware Question**
    * *Given* the user opens a new or existing conversation they own,
    * *When* the user asks a wellness, nutrition, or diet question,
    * *Then* the assistant should use relevant conversation history and available context from the current profile, computed metrics, active weight goal, and active 21-day plan. Healthora should store the user and assistant messages in order in `ai_messages` under the user's `ai_conversations` thread and include genuine source metadata when available.
  * **Scenario 2: Handling Upstream AI Unavailability**
    * *Given* the user has submitted a question in their conversation,
    * *When* the upstream AI service returns `503 Service Unavailable` or times out,
    * *Then* the backend should return `502 Bad Gateway` for the upstream failure or `504 Gateway Timeout` for the timeout, and the chat should display a retryable service-unavailable message while preserving the conversation.

---

## Key Business Rules & Assumptions

1. **Use Case Traceability:** US-01 through US-09 map to UC-01 through UC-09 by numeric suffix and share the same names. The assistant detail diagram covers UC-08 and UC-09.
2. **Metabolic Calculation Formulas:**
   * **BMI Formula:** $\text{Weight (kg)} / (\text{Height (m)})^2$
   * **BMR Formula:** Compute Mifflin-St Jeor BMR from the current inputs on demand.
     * *Male calculation input:* $(10 \times \text{weight in kg}) + (6.25 \times \text{height in cm}) - (5 \times \text{age in years}) + 5$
     * *Female calculation input:* $(10 \times \text{weight in kg}) + (6.25 \times \text{height in cm}) - (5 \times \text{age in years}) - 161$
   * **Latest Weight:** Select the first measurement ordered by `measured_at`, `created_at`, and `id`, all descending.
3. **Local Calendar Dates:** Plan effectiveness, cycle-day selection, and check-ins use local dates in `Europe/Istanbul`. Day 1 is at offset zero from `start_date`. A plan applies on or after both `start_date` and `active_from` and before `active_until` when an end date is set. Check-in changes are accepted only for today's local date.
4. **Published Plan Content:** Changes to an active or archived plan's content require a new plan version.
5. **Protected API Requests:** The backend derives identity from the verified Firebase ID token. Return `404 Not Found` for absent resources and for resources outside the caller's ownership.

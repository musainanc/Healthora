# Backend Decisions

**CMPE 331 / Healthora · Task 00**

Confirmed rules define shared behavior for implementation. Suggested v1 defaults describe implementation choices that module owners can refine. The data model defines the corresponding persistence rules. [Data model](DATA_MODEL.md)

## Confirmed rules

### 21-day plan cycle

For a date within a plan's effective period, compute `dayNumber = (calendarDaysSinceStart % 21) + 1`. Calculate `calendarDaysSinceStart` as the difference between local calendar dates in `Europe/Istanbul`, with the start date at offset zero. Day 22 uses the original day 1. The cycle requires neither cloned rows nor a new AI generation request.

### Daily adherence check-in

The API accepts writes and updates only for today's `Europe/Istanbul` date and the authenticated user's plan applicable on that date. One row per user and date supports changing the answer by upsert. `true` means Yes, `false` means No, and a missing row means `unanswered`. Today-only behavior is an API rule. The data model also supports reading historical check-ins.

### Adherence streak

Derive the streak from `plan_check_ins` at read time. If today's answer is Yes, count consecutive Yes answers backward from today. If today is unanswered, start at yesterday. If today's answer is No, return zero. Stop at the first No or missing day in the backward scan. Count across plan boundaries because a plan change alone does not reset the streak.

### Plan activation

Activating a `saved` plan archives the current `active` plan, when one exists, and activates the replacement in the same transaction. Set the old plan's `active_until` to the first local date on which it ceases to apply. If the user already has a check-in for today, the switch still succeeds: the replaced plan applies through today with that answer, and the new plan starts on the next local date. A user can also delete an owned plan, which deletes the check-ins recorded for it after a client confirmation. Preserve historical check-ins and create a new plan version for changes to published content.

## Suggested v1 defaults

- Resolve the local date once per write operation so each request uses a consistent date if it crosses midnight.
- Serialize activation and check-in writes for the same user, then evaluate both rules inside their respective transactions. This keeps a concurrent check-in with the plan that applied when it was recorded.

## G05 — H4 calculation rules

Use the latest owned weight ordered by `measured_at DESC, created_at DESC, id DESC`. Compute completed years from `birthDate` on the current Europe/Istanbul calendar date. For a February 29 birthday, advance the age on March 1 in non-leap years.

BMI is `weightKg / (heightCm / 100)²`. For adults (18 and older), estimate BMR in kcal/day using Mifflin–St Jeor: `10 × weightKg + 6.25 × heightCm − 5 × ageYears + adjustment`. The adjustment is +5 for `male` and −161 for `female`. Use positive valid weight and height values from H3. Accept existing profile records as stored and treat absent or unsupported calculation inputs as unavailable.

| Activity level | Multiplier |
| --- | ---: |
| `sedentary` | 1.2 |
| `lightly_active` | 1.375 |
| `moderately_active` | 1.55 |
| `very_active` | 1.725 |
| `extremely_active` | 1.9 |

Treat a raw BMR of zero or less as unavailable. Return `null` for BMR, maintenance and goal energy in this case, and still calculate BMI when its inputs are valid. Estimate maintenance energy as raw BMR × activity multiplier. Apply the v2 goal adjustment (owner decision, 2026-11-28) to that estimate. For `weight_loss`, subtract 20% of maintenance, at most 750 kcal/day, and never go below 1500 kcal/day for `male` or 1200 kcal/day for `female`, capping that floor at maintenance. For `weight_gain`, add 10% of maintenance, at least 250 and at most 500 kcal/day. `maintenance` adds zero. A proportional change suits both small sedentary and large active adults better than the v1 fixed ±250 kcal/day, and the floors follow common guidance for unsupervised weight loss. These are product defaults for educational estimates. Treat a loss target at or above current weight and a gain target at or below current weight as unavailable. A missing target weight does not prevent a goal estimate because it does not determine the adjustment. A missing or unsupported activity level or goal type leaves the dependent estimate unavailable.

Calculate using unrounded intermediates. Return BMI to two decimal places and round energy to the nearest whole kcal/day. Use JSON `null` for each unavailable metric independently.

| Inputs (unless changed, 80 kg, 180 cm, 25 years, male, sedentary) | BMI | BMR | Maintenance | Goal estimate |
| --- | ---: | ---: | ---: | ---: |
| Loss, target 75 kg | 24.69 | 1805 | 2166 | 1733 |
| Gain, target 85 kg | 24.69 | 1805 | 2166 | 2416 |
| Maintenance, moderately active | 24.69 | 1805 | 2798 | 2798 |
| Female, lightly active, maintenance | 24.69 | 1639 | 2254 | 2254 |
| Loss, target 85 kg | 24.69 | 1805 | 2166 | null |
| Loss, 120 kg, 190 cm, very active | 33.24 | 2268 | 3911 | 3161 |
| Loss, 50 kg, 155 cm, 45 years, female | 20.81 | 1083 | 1299 | 1200 |
| Missing birth date, maintenance | 24.69 | null | null | null |
| Unsupported activity, maintenance | 24.69 | 1805 | null | null |
| Missing goal | 24.69 | 1805 | 2166 | null |
| 20 kg, 80 cm, 110 years, female, sedentary, maintenance | 31.25 | null | null | null |
| No weight measurement | null | null | null | null |

## G27 — Lab results in chat (owner decision, 2026-11-24)

The project owner (@musainanc) decided the following for G27. In this specific context it overrides the earlier rules: the [agent guide](../../.AGENTS/AGENTS.md), [Scope](SCOPE.md) (reference-range categorization) and the "values never leave the worker" rule in the [AI contract](AI_CONTRACT.md).

- A PDF is attached to a chat message and is never answered on its own. The reply uses the user's message and the recognised lab results.
- For each recognised catalog test, the worker returns the value, unit, H/L flag and the reference range printed by the lab. These go to Gemini for that reply only and are not stored or logged. Names, identifiers, dates and other row text stay in the worker.
- Express labels a result low, high, in range or unknown using only the lab's printed range or flag. Healthora never supplies or invents a reference range.
- The assistant may suggest simple common foods only for low vitamin and mineral results (vitamin D, B12, folate, iron, ferritin, magnesium, calcium, vitamin C, zinc). It gives no diagnosis, interpretation, supplements or doses. Other out-of-range tests are referred to a healthcare professional.
- A plan change is only proposed through the existing reviewed preview. It must be small and needs the user's approval.
- Every such reply ends with "I'm not a doctor. Please consult a qualified healthcare professional regarding your lab results." or its Turkish equivalent, enforced by the server.

Rationale (owner): the ranges come from the user's own lab report, the assistant states it is not a doctor, and the plan changes are small, harmless food additions.

### G27 revision (owner decision, 2026-11-28)

Listing each test with its in-range or out-of-range status gave users nothing they could not read in their own report, and the assistant often declined to suggest foods. The project owner replaced the reply rules above as follows. Value handling, the server-derived status, the reviewed plan hand-off and the disclaimer stay unchanged.

- The assistant does not list the tests, say which are within or outside the range, or count them. It never repeats values, units or ranges.
- A food question based on lab results is always in scope. The assistant gives practical food and eating-pattern suggestions that fit the statuses: foods rich in a low vitamin or mineral, and general patterns (more fibre, less saturated fat, fewer added sugars and similar) for other out-of-range tests with a well-known dietary link. It still gives no diagnosis, condition names, interpretation, supplements or doses.
- Express stores the assistant's own answer. If it repeats a lab value, or the provider declines, Express substitutes server-owned food suggestions instead of a status list or a refusal.

### G27 food options revision (owner decision, 2026-11-28)

The server-owned food options were too short for the recognised tests and could conflict with the user's diet, for example fish for a vegan plan request. The project owner extended and filtered them as follows. Value handling, the statuses, the reviewed plan hand-off and the disclaimer stay unchanged.

- Food suggestions also cover low vitamin A, vitamin B1, vitamin B6, vitamin E, potassium, phosphorus and selenium, and the report reader recognises vitamin A, B1, B6 and E and selenium. Low sodium or chloride gets no food advice because salt advice can do harm. It is handled like other out-of-range tests.
- Express lists up to five ordinary whole foods for each low nutrient, with the richest everyday sources first, based on the NIH Office of Dietary Supplements fact sheets. It never lists supplements, doses or fortified products.
- Before Express offers food options in a fallback reply or a plan hand-off, it removes foods that conflict with the caller's stored vegetarian or vegan preference, with a vegetarian or vegan request in the message or plan instruction, with a stored allergy, or with an excluded food. An allergy to one tree nut or fish removes the whole group. A nutrient left without options is omitted. The plan hand-off keeps the food groups that fit the plan request limit, in order.
- Lab turns give the assistant the caller's dietary preferences, restrictions and allergies.

### G27 interpretation revision (owner decision, 2026-11-28)

The food-only reply could not explain a report: the prompt forbade quoting values or naming what a result pattern means, and Express replaced every reply that quoted a value with fixed food suggestions. The project owner overruled those limits so that the assistant gives a short interpretation followed by nutrition advice. It replaces the reply rules of the G27 decision and of the G27 revision above.

**Stays the same:**
- The PDF is never stored.
- The server-derived status still comes from the lab's printed range.
- Plan changes still go through the reviewed preview.
- The assistant never prescribes or doses medication.

**Changes:**
- **Report rows:** the worker returns the report rows with personal rows removed and long digit runs redacted, plus the tested person's sex and age when printed. They go to Gemini for that reply only and are not stored or logged. A lab table outside the catalog is read as well.
- **Interpretation:** the assistant summarises the report by system, quoting abnormal and borderline values with their units. It says what each pattern commonly points to and may name the condition, such as diabetes, anemia or reduced kidney function, without presenting it as a confirmed diagnosis. For tests printed without a range, such as eGFR, fasting glucose and HbA1c, it uses widely accepted adult reference values supplied in the instruction.
- **Nutrition advice:** follows the summary and accounts for interacting findings. The assistant names the relevant specialty when follow-up is needed. A lab report is never declined.
- **Stored reply:** Express keeps the model's interpretation, values included. The server-owned food suggestions are used only when the provider declines or returns no text. A plan instruction that repeats a lab value is still dropped.
- **Notice:** the "I'm not a doctor" notice is no longer part of the model instruction, so it cannot push the model toward refusing. Express still appends it to every lab-turn reply.
- **Follow-up turns:** after the latest lab reply leaves the 12-message history window, Express sends it as `earlierLabSummary`. The read is scoped by `user_id` and conversation and identified by the server notice, so no schema change is needed.

Rationale (owner): users attach a report to understand it, and the earlier limits produced vague or fabricated-sounding answers. The interpretation is educational, ends with the notice, and points to the relevant specialist.

## Nutrition targets (owner decision, 2026-11-28)

Plan instruction version 2 set protein as 15–25% of energy, so protein grew with the energy target. A 75 kg user aiming for 80 kg received about 180 g/day, or 2.4 g/kg. The project owner asked for targets that follow common guidance for each goal. `calculateNutritionTargets` now sets energy, protein, fat and carbohydrate ranges, used by meal plans and chat. The exact table is in the [AI contract](AI_CONTRACT.md#nutrition-targets).

- **Protein by goal:** set per kilogram of body weight, never as a share of energy.
  - Weight loss: 1.2–1.6 g/kg, target 1.4. A deficit preserves lean mass better at this intake.
  - Maintenance: 1.0–1.4 g/kg, or 1.2–1.6 g/kg when moderately active or more.
  - Weight gain: 1.4–1.8 g/kg, target 1.6. The benefit for muscle gain levels off near 1.6 g/kg (Morton et al., 2018, *Br J Sports Med*; ISSN position stand on protein and exercise, 2017).
  - Very and extremely active users get 0.2 g/kg more when losing or gaining.
  - The RDA of 0.8 g/kg stays below every band.
- **Reference weight:** above a BMI of 25, protein uses the weight at BMI 25, so targets for people with obesity stay realistic.
- **Fat:** 25–35% of energy (target 30%), within the IOM acceptable range of 20–35%.
- **Carbohydrates:** the remaining energy, at least 130 g/day (the RDA) and at most 65%. Protein stays at or below 35% of energy. On low energy targets, fat and then protein move toward their minimums to keep 130 g of carbohydrates.
- **Validation:** Express rejects a generated full day whose protein falls below 85% of the minimum or above 115% of the maximum, or whose fat supplies under 20% or over 40% of its energy, so another attempt runs.

These are educational defaults, like the H4 energy rules. The H4 metrics responses are unchanged.

## Open module dependencies

| Module | Pending decision |
| --- | --- |
| U5 | Review the [Gemini integration contract](AI_CONTRACT.md) with the AI team. Verify deployment credentials and live behavior with synthetic inputs before enabling the adapter. **PDF submissions: overruled by human decision for G27.** On 2026-11-24 the project owner (@musainanc) decided that PDF reading is enabled whenever the Gemini adapter is configured, without a separate provider retention check. See the G27 lab results decision below for what reaches Gemini. Optional AI row matching sends masked rows and still needs separate team approval in the [AI contract](AI_CONTRACT.md#transient-pdf-v2). |
| U7 | Select the hosting target for the Express service and confirm its deployment requirements. |

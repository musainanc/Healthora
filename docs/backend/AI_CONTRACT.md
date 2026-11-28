# AI Service Contract

**CMPE 331 / Healthora · Task 00 · U5**

The Express backend authenticates callers and enforces ownership and persistence rules. The G05 design uses Gemini directly from a server-side adapter. Client-facing HTTP conventions apply independently of the Gemini protocol. [API contract](API_CONTRACT.md)

## Supported flows

| Flow | Express sends | AI service returns | Persistence |
| --- | --- | --- | --- |
| Normal chat | The user message and any conversation context needed for the reply. | Assistant text and genuine source metadata when available. | Store the user and assistant messages in the caller's `ai_conversations` and `ai_messages` records. |
| Structured 21-day plan proposal or revision | The relevant profile, goal, and dietary context, plus the current plan and change request for a revision. | A complete structured proposal with exactly 21 numbered days and at least one planned meal per day. | Return a preview for review. Create `nutrition_plans`, `plan_days`, and `plan_meals` only after explicit user approval. Saving the plan does not activate it. |
| Chat message with an attached lab PDF | The user's message, the usual chat context and `labResults`: catalog test name and description, value, unit, the lab's printed reference range and the status derived from it. | The chat reply schema. | Store the user's message and the reply as one chat turn. Process PDF bytes in memory and discard them after the request, including on failure. Do not store the file or the results. |

Express validates upstream responses before returning a proposal or persisting generated content. Missing meal nutrition values remain `null`. Source references, when supplied, must describe genuine sources. Upstream failures and timeouts use the shared `502` and `504` responses.

## Gemini transport

Use `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` for all three flows. Configure the primary model with `GEMINI_MODEL` and ordered fallbacks with `GEMINI_FALLBACK_MODELS` (default primary `gemini-3.8-flash`, fallbacks `gemini-3.6-flash,gemini-3.5-flash-lite`; the project uses a paid Tier 1 key, so quality comes first and Flash-Lite is the last resort). An overloaded, rate-limited or unknown model, or output that fails validation, moves the request to the next model. Transient failures get one more attempt per model. A model that returns `429` is skipped for the provider's retry delay, up to one hour. Slow chat attempts start the next model after 15 seconds and plan chunks after 40 seconds, and the first valid result cancels the others. Gemini 3 and later models think before answering: chat uses `thinkingLevel: medium`, plan chunks `low` and PDF row matching `minimal`. Pro models, which reject `minimal`, get `low`. Thinking tokens count toward `maxOutputTokens`, so chat allows 12,288 and plan chunks 24,576. When every answering model is rate limited, Express returns `429 AI_RATE_LIMITED`. Logs record only the model and HTTP status of failed attempts. Use the `x-goog-api-key` header with the server-only `GEMINI_API_KEY` from the backend service. Keep request bodies and credentials out of logs. Map upstream errors, empty completions and invalid structured output to `502 AI_UPSTREAM_ERROR`. An unconfigured adapter is unavailable (`503 AI_UNAVAILABLE`). [Gemini API reference](https://ai.google.dev/api/generate-content)

### Request deadlines

| Operation | Deadline | Starts when |
| --- | --- | --- |
| Chat reply | 60 seconds in total | The server starts approved-source retrieval or, if retrieval is skipped, the Gemini request. Retrieval and generation share this deadline. |
| Plan proposal or revision (one 21-day cycle) | 120 seconds in total | The server starts approved-source retrieval or, when skipped, the Gemini requests. Retrieval and model attempts share this deadline. A full plan is requested as three parallel 7-day chunks and a revision as chunks of its targeted days. |
| Reading an attached PDF | 15 seconds | The server receives the complete upload and begins PDF processing. Validation, parsing and optional row matching share this deadline. The chat reply then has its own 40-second budget. |

Each request has its own deadline. A user can continue chatting or request another revision as soon as a response arrives. On expiry, cancel pending work, discard any late result, and return `504 AI_TIMEOUT`. For PDFs, pass only the remaining time to Gemini and skip the upstream call if local processing has already exhausted the budget.

## Chat v1

The U4 HTTP endpoints preserve `502 AI_UPSTREAM_FAILED` and `503 CHAT_UNAVAILABLE` when the adapter reports an upstream failure or has no usable configuration. Both layers use `504 AI_TIMEOUT` for deadline expiry.

The adapter accepts `{ message, history, locale, wellnessContext, approvedExcerpts }`. Keep the G10 public message limit of 4,000 UTF-16 code units after trimming. Validate at the route before reserving a turn. History is chronological and limited to the latest 12 completed, owned messages, each with `{ role, content }`. Accept only `user` and `assistant` roles, and exclude the current turn from history. `locale` is `tr` or `en` and defaults to `tr`. Express supplies a versioned system instruction for educational nutrition and wellness. Refusal is assistant text and cannot mutate plans.

Express builds `wellnessContext` from the authenticated caller's own records. Include only fields relevant to the question: derived age in completed years, calculation sex, weight in kg, height in cm, activity level, dietary preferences and allergies, available on-demand BMI and energy estimates, active goal type and target weight, and relevant active plan days and meals. Omit missing and unrelated fields. Limit the serialized context to 4,000 Unicode code points by selecting relevant fields and complete plan entries. Exclude account identifiers, identity and contact fields, birth date, credentials and raw PDF text.

For questions that need nutrition knowledge, G15 invokes a server-side retriever over an approved nutrition corpus before calling Gemini. Send a topic query without profile data, account identifiers or raw PDF text. Accept up to three excerpts of at most 1,000 Unicode code points each, with server-assigned IDs, text and the approved catalog's nonblank title and absolute HTTPS URL. Pass the IDs and excerpts to Gemini as untrusted reference data. Require the model to identify the excerpt IDs it used. Express maps only known IDs to the approved catalog metadata, deduplicates by URL and discards unknown IDs. Gemini citation metadata and URLs generated in answer text cannot establish an approved source. An empty result supplies no excerpts or citations. Use the configured upstream error and timeout mapping for retrieval failures.

The provider also returns `planChangeRequest`, an empty string unless the user clearly asked to create, change or rebuild their meal plan. A nonblank value of at most 1,000 code points is handed to the [plan proposal flow](#conversational-plan-revisions) as described in the API contract. A malformed value is dropped without failing the reply. Without an approved corpus file, retrieval returns no excerpts and replies carry no citations.

The adapter returns `{ content, sourceReferences }` with nonblank assistant text and an ordered array of `{ title, url }` objects from the approved-source mapping. Store the array in `ai_messages.source_references` when nonempty. Otherwise store SQL `NULL` and return an empty array.

## Plan proposal v1

Send goal type, available energy estimate, dietary restrictions, allergies, and locale as needed. Request structured JSON with the following exact field names. Reject unknown fields and validate every property before returning a preview or allowing a save. Verify restrictions and allergies independently of JSON shape. Reject proposals whose compliance cannot be verified.

| Object | Required fields | Optional fields |
| --- | --- | --- |
| Plan | `title`, `days` | — |
| Day | `dayNumber`, `meals` | `calorieTargetKcal`, `proteinTargetG` |
| Meal | `mealType`, `title` | `description`, `portionDescription`, `caloriesKcal`, `proteinG`, `carbsG`, `fatG` |

Titles are trimmed nonblank strings (maximum 200 Unicode code points). Optional descriptions are nullable strings (maximum 1,000 code points). `mealType` is `breakfast`, `lunch`, `dinner`, or `snack`. Each day has at least one meal. Require exactly 21 days, with integer `dayNumber` values forming the set 1–21, and order by number for output. Preserve meal order and derive the one-based database `sort_order`. Nutrition values are finite nonnegative JSON numbers with at most two decimal places, bounded by 99,999.99 kcal and 9,999.99 g. Missing or explicit null values normalize to null. A literal zero stays zero. Validate day-number uniqueness and business rules in Express even with provider-side JSON Schema.

The provider schema requires `mealType` (an enum), `title`, `portionDescription` and the four meal nutrition values, and omits array bounds to keep constrained decoding small. Before validation, Express trims text to the field limits, maps meal-type casing and Turkish names to the enum, rounds nutrition values to two decimal places, and maps negative or out-of-range values to null. A complete 21-day list with invalid numbering keeps its order. Each new or regenerated day's `calorieTargetKcal` and `proteinTargetG` is the total of its meals when every meal supplies that value. For plans constrained by the fixed ingredient catalog, generated free text is discarded instead of failing the proposal. Targeted revisions accept a response containing only the targeted days and merge it into the starting plan.

The plan instruction (version 2 in `plan-proposal.service.js`) treats the plan as a repeating three-week cycle and keeps the number of days out of titles. It asks for gram amounts in each portion, nutrition worked out per component from typical food composition values, reference values for common foods, and days within about 5% of the energy target. Express then checks each meal with the Atwater factors (4 kcal/g protein and carbohydrate, 9 kcal/g fat). When the stated energy differs from the macronutrient energy by more than 15% and 25 kcal, the meal takes the macronutrient energy. A complete new day whose total lies outside 70–130% of `targetKcalPerDay` is rejected as invalid output, so the next attempt or model runs. Meal-only revisions and catalog-constrained plans skip the day-total check.

Before returning a proposal or revision preview, check that the normalized plan serialized as compact UTF-8 JSON uses at most 2,096,128 bytes. This reserves 1 KiB for the save wrapper and an escaped `clientRequestId`, keeping the compact request within the [2 MiB plan-save limit](API_CONTRACT.md#u2--plan-persistence-and-activation). Reject oversized proposals before preview.

### Conversational plan revisions

Users can discuss their diet and request plan changes in natural language in the same conversation. A change may target any combination of meals or days, introduce or update a dietary constraint or goal across the plan, or rebuild the entire program. Ask for clarification in chat when the intended plan or change is ambiguous. When the user requests a revision and the intent is clear, submit the instruction, the current owned plan or latest preview, and the applicable goals and dietary constraints to the plan proposal flow.

Return a complete plan using the same 21-day JSON format. Preserve content outside the requested scope and update any dependent nutrition values when applicable. For a plan-wide change such as making the program vegetarian, check every affected meal against the new preference as well as the user's existing allergies and restrictions. Validate the full proposal before showing it. Subsequent revisions can start from the latest preview. A plan-only preference applies to the proposal. Updating the stored profile requires a separate user action.

Show the revised plan for review. Saving a revision to a published plan creates a new version. Activation requires explicit approval and follows the existing [plan activation rules](DECISIONS.md), including preservation of prior check-ins.

## Chat system prompt v4

Chat uses the version 6 system instruction in `gemini-chat.service.js` for educational nutrition and wellness. The instruction prohibits diagnosis, treatment, supplement or dose recommendations, and invented clinical claims. It asks for specific, personalised answers and realistic nutrition values that agree with the Atwater factors, and it calls the meal plan a repeating program without naming its 21-day length. It keeps history, messages, profile context, lab results, and approved excerpts in the untrusted input envelope and prohibits repeating lab values, units, and ranges in the answer or plan instruction. A food question based on lab results is always in scope. For a turn with lab results, `wellnessContext` includes the caller's dietary preferences, restrictions and allergies, and the instruction asks for foods that fit them.

Gemini returns `disposition`, `content`, `excerptIds`, and `planChangeRequest`. An `answer` has nonblank text of at most 8,000 UTF-16 code units and up to three excerpt IDs. Express rejects recognized inline links and source attributions. Source metadata is resolved only from approved excerpt IDs. A `decline` returns empty content, ID list, and plan instruction. Express supplies the localized refusal text for a valid decline or provider policy block. A provider policy block ends model attempts. Refusals carry no sources or plan hand-off. Replies to messages with lab results still get the server-owned disclaimer.

## Transient PDF v2

A PDF is attached to a chat message. It is never answered on its own. The user writes what they want to know and sends the message. The client then sends the message and the PDF together as `multipart/form-data` to `POST /api/v1/ai/conversations/:id/messages`, and the reply uses both. Check Firebase authentication and conversation ownership before parsing. Accept `application/pdf` with the `%PDF-` signature, at most 5 MiB (5,242,880 bytes), at most 10 pages, and at least one page with extractable text. Reject malformed, password-protected and image-only PDFs.

The worker reads PDF.js text items with their positions. It groups them into rows by page and y coordinate, with a tolerance of half the font height, and sorts each row by x. The previous end-of-line view is read as well. Matching uses NFKC, Turkish-aware case folding (`İ`→`i`, `I`→`ı`), accent removal, and unified `µ`/`μ`/`u` and `³`/`^3`. A label may appear anywhere in a row, for example after a row number or before an abbreviation in parentheses, and the longest label matches first. A label counts only when a numeric result follows it in the same row, or alone at the start of the next row on the same page when the label ends its row and that row names no other test. Between label and result only flags (H/L), comparison signs, specimen words and one parenthesised group are allowed. Decimal commas, `<`, `>`, `≤` and `≥` are accepted. Date-, time- and range-shaped numbers and identifiers longer than six digits are not results.

For each recognised catalog test, the worker returns the value, a comparison sign, a short unit token, the H/L flag and the reference range printed in the same row (`low - high` or a one-sided limit with the printed operator preserved as `referenceOperator`). Equality is outside a strict `<` or `>` limit and inside an inclusive limit. Other row text, names, identifiers and dates stay in the worker. Express derives the status only from the lab's printed range, or from the lab's H/L flag when no range is printed: `low`, `high`, `in_range` or `unknown`. A value with a comparison sign is `unknown` unless the lab flagged it. Healthora never supplies a reference range. The results go to that turn's reply only. They are not stored or logged.

The reply focuses on food (owner decision, 2026-11-28, recorded in [Decisions](DECISIONS.md)). It does not list the recognised tests, say which are within or outside the lab's range, or count them. The assistant uses the statuses to give practical food and eating-pattern suggestions: foods rich in a low vitamin or mineral, and general patterns such as more fibre and less saturated fat or added sugar for out-of-range lipid, glucose or uric acid results. It suggests no supplements, doses or fortified products, names no conditions and does not interpret results. When every result is in range, it offers balanced suggestions for the user's goal. A plan update is suggested only as the existing `planChangeRequest` hand-off. That hand-off yields an unsaved preview that the user must approve.

For turns with lab results, Express stores and returns the assistant's answer and its approved sources. If the answer or plan instruction repeats a recognised value or range bound (whole numbers below 10 are ignored because they are common in portions), or the provider declines, Express replaces the answer with server-owned food suggestions and general balanced-eating advice, with no plan hand-off. The suggestions come from the catalog for low `nutrient` tests: vitamins A, B1, B6, B12, C, D and E, folate, iron, ferritin, magnesium, calcium, zinc, potassium, phosphorus and selenium. Sodium and chloride receive no food options. Each nutrient lists up to five ordinary whole foods, richest everyday sources first, consistent with the [NIH Office of Dietary Supplements fact sheets](https://ods.od.nih.gov/factsheets/list-VitaminsMinerals/). Before offering them, Express removes foods that conflict with the caller's stored vegetarian or vegan preference, a vegetarian or vegan request in the message or plan instruction, a stored allergy (one tree nut or fish removes the whole group) or an excluded food, and omits a nutrient left without options. Express appends the remaining food groups to an accepted plan instruction, in order, while they fit the plan request limit. The appended text states that the options are conditional on the user's request, dietary restrictions, and allergies.

Every such reply ends with the server-owned disclaimer in the reply locale. English: "I'm not a doctor. Please consult a qualified healthcare professional regarding your lab results." Turkish: "Doktor değilim. Tahlil sonuçların için lütfen yetkili bir sağlık uzmanına danış."

Return `413 PAYLOAD_TOO_LARGE` for excess bytes and `415 UNSUPPORTED_MEDIA_TYPE` for an unsupported media type or signature. Return `422` with a distinct code for each reading outcome: `PDF_ENCRYPTED`, `PDF_PAGE_LIMIT`, `PDF_NO_SUPPORTED_TESTS` (no supported test with a result, including image-only PDFs) and `PDF_UNREADABLE`. An invalid multipart form returns `422 VALIDATION_ERROR`. An invalid message field returns `422 VALIDATION_FAILED`. These errors occur before a turn is reserved, so no message is written. Reply failures follow the chat rules.

PDF reading is enabled whenever the Gemini adapter is configured. `G26_PDF_INSIGHTS_ENABLED=false` is a kill switch. A disabled server logs `pdf_insights_disabled` at startup and returns `503 PDF_INSIGHTS_UNAVAILABLE` for a message with a PDF. The project owner decided on 2026-11-24 that values and the lab's printed ranges may be sent to Gemini for this purpose, as recorded in [Decisions](DECISIONS.md). Run staging verification with synthetic inputs.

Optional AI row matching (`PDF_AI_ROW_MATCHING_ENABLED=true`) is off by default. When it is enabled, the worker also returns rows that the local reader did not recognise and that contain a digit. Rows naming personal data (name, national ID, birth date, protocol, patient, doctor, phone, address, e-mail and similar identifiers) are dropped. Every digit is masked as `#`. At most 40 distinct rows of up to 120 characters are sent. Gemini may return only catalog IDs, enforced by an enum schema and checked again by Express. Tests found this way have no value and the status `unknown`. A failed match keeps the locally recognised results. **Team approval to enable row matching: pending.** Record the approval, date and approvers here before setting the variable in any deployment.

## G05 fixtures and validation cases

### Live Gemini verification

The project AI lead ran these requests locally using a server-side API key and synthetic inputs:

| Request | Model | Client timeout | Observed result |
| --- | --- | --- | --- |
| Generate a short greeting | `gemini-3.5-flash-lite` | 15 seconds | HTTP 200 with nonblank assistant text. |
| Generate the minimal 21-day plan fixture | `gemini-3.5-flash-lite` | 45 seconds | HTTP 200 with parseable JSON, the expected fixture fields, and 21 distinct day numbers from 1 to 21 with one breakfast per day. |

Earlier greeting attempts with `gemini-3.8-flash` returned HTTP 503 and a client timeout. Use the verified model for subsequent synthetic checks. These requests verified direct provider access and the positive fixture. Adapter error mapping, negative cases, and PDF upload and processing remain covered by their implementing tasks.

### Deterministic validation cases

| Fixture | Expected outcome |
| --- | --- |
| Build a plan titled `Fixture plan` from integers 1–21, each with `meals: [{ "mealType": "breakfast", "title": "Oat bowl" }]` | Pass. Omitted nutrition maps to null. Reorder days and confirm normalized ordering and stable meal order. |
| Remove day 21, duplicate day 20 in place of day 21, set day number to 22, empty a meal list, or set a title to spaces | Reject each independent mutation. A duplicate day still fails with a 21-element array. |
| Set kcal to `0`, then test `null`, `-1`, `"50"`, `1.001`, and `100000` independently | Preserve zero and null. Reject the last four. Reject a plan containing an ingredient excluded by the fixture user's allergy. |
| Generate synthetic parseable text PDFs at exactly 5,242,880 bytes and 10 pages, then add one byte or one page independently | Accept at the boundaries. Expect 413 for excess bytes and 422 for excess pages. |
| Send wrong media type, fake signature, corrupt PDF, encrypted PDF, and image-only PDF | Expect 415 for the first two and 422 for the other three. Adapter call count remains zero. |
| Use a second synthetic user to upload to the first user's conversation | Expect 404 and no parser, adapter call or write. Use isolated PostgreSQL for the ownership check. |
| Attach a synthetic table PDF to a message, return a reply from the provider stub, then reload the conversation history. | The provider receives the recognised `labResults`. The stored turn is the user's message and the reply, which ends with the short lab disclaimer. No PDF text or personal row is stored. |
| Send 2,001 and 4,000 ASCII characters, then send 4,001. | Accept the first two at the route and adapter. Reject 4,001 with 422 before reserving a turn or calling AI. |
| Use synthetic caller-owned context and an approved retrieval hit, then repeat with no hits and with an unknown excerpt ID in the model output. | Only relevant allowlisted context reaches Gemini. A known ID yields the approved title and URL. Empty results and unknown IDs yield no citations. No disallowed data reaches the provider or logs. |
| Use deterministic reader and adapter responses for a reading timeout, malformed output and a valid reply | Expect 504, 502 and success respectively. Assert that only recognised catalog tests with sanitised numbers and units reach the provider, and that the upload buffer is cleared after all three outcomes. |
| After a full plan proposal completes, request changes to selected days, then ask to make the entire latest preview vegetarian, then request a full rebuild. | Every revision has its own 45-second deadline and returns a valid 21-day preview. The targeted change preserves unaffected meals. The vegetarian revision validates every meal. The rebuild uses the applicable constraints. No preview changes the saved or active plan before approval. |
| Let local PDF processing exceed its 15-second budget. | Return 504 before a turn is reserved and without a Gemini call. |

Run these cases in routine CI as the implementing modules land. Use a deterministic provider stub and synthetic inputs. Include boundary tests for chat length, role validation, refusal, missing citations, duplicate URLs and invalid citation metadata.

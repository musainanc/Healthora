# AI Service Contract

**CMPE 331 / Healthora · Task 00 · U5**

The Express backend authenticates callers and enforces ownership and persistence rules. The G05 design uses Gemini directly from a server-side adapter. Client-facing HTTP conventions apply independently of the Gemini protocol. [API contract](API_CONTRACT.md)

## Supported flows

| Flow | Express sends | AI service returns | Persistence |
| --- | --- | --- | --- |
| Normal chat | The user message and any conversation context needed for the reply. | Assistant text and genuine source metadata when available. | Store the user and assistant messages in the caller's `ai_conversations` and `ai_messages` records. |
| Structured 21-day plan proposal | The relevant profile, goal, and dietary context for generating a plan. | A structured proposal with exactly 21 numbered days and at least one planned meal per day. | Return a preview for review. Create `nutrition_plans`, `plan_days`, and `plan_meals` only after explicit user approval. Saving the plan does not activate it. |
| Transient blood-test PDF explanation | A bounded excerpt of locally extracted, de-identified text. | An educational explanation as text. | Persist only the explanation as an `assistant` message. Process PDF bytes in memory and discard them after the request, including on failure. |

Express validates upstream responses before returning a proposal or persisting generated content. Missing meal nutrition values remain `null`. Source references, when supplied, must describe genuine sources. Upstream failures and timeouts use the shared `502` and `504` responses.

## Gemini transport

Use `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` for all three flows. Configure the stable Flash model with `GEMINI_MODEL`. Use the `x-goog-api-key` header with the server-only `GEMINI_API_KEY` from the backend service. Keep request bodies and credentials out of logs. Use request deadlines of 15 seconds for chat, 45 seconds for plan generation and 30 seconds total for PDF processing, including parsing. Cancel pending upstream work on expiry and return `504 AI_TIMEOUT`. Map upstream errors, empty completions and invalid structured output to `502 AI_UPSTREAM_ERROR`. An unconfigured adapter is unavailable (`503 AI_UNAVAILABLE`). [Gemini API reference](https://ai.google.dev/api/generate-content)

## Chat v1

The adapter accepts `{ message, history, locale }`. Trim the nonblank user message and limit it to 2,000 Unicode code points. History is chronological and limited to the latest 12 completed, owned messages, each with `{ role, content }`. Accept only `user` and `assistant` roles, and exclude the current turn from history. `locale` is `tr` or `en` and defaults to `tr`. Express supplies a versioned system instruction for educational nutrition and wellness and keeps profile, account identifiers, credentials and raw PDF text out of chat context. Refusal is assistant text and cannot mutate plans.

The adapter returns `{ content, sourceReferences }` with nonblank assistant text. `sourceReferences` is an ordered array of `{ title, url }` objects from trusted retrieval or provider citation metadata. Accept nonblank titles and absolute HTTPS URLs, deduplicate by URL, and discard malformed entries. Store this array in `ai_messages.source_references` when nonempty, otherwise store SQL `NULL` and return an empty array. Chat v1 uses no web retrieval, so citations appear only if genuine metadata is provided. Never use URLs generated in answer text as metadata.

## Plan proposal v1

Send goal type, available energy estimate, dietary restrictions, allergies, and locale as needed. Request structured JSON with the following exact field names. Reject unknown fields and validate every property before returning a preview or allowing a save. Verify restrictions and allergies independently of JSON shape. Reject proposals whose compliance cannot be verified.

| Object | Required fields | Optional fields |
| --- | --- | --- |
| Plan | `title`, `days` | — |
| Day | `dayNumber`, `meals` | `calorieTargetKcal`, `proteinTargetG` |
| Meal | `mealType`, `title` | `description`, `portionDescription`, `caloriesKcal`, `proteinG`, `carbsG`, `fatG` |

Titles are trimmed nonblank strings (maximum 200 Unicode code points). Optional descriptions are nullable strings (maximum 1,000 code points). `mealType` is `breakfast`, `lunch`, `dinner`, or `snack`. Each day has at least one meal. Require exactly 21 days, with integer `dayNumber` values forming the set 1–21, and order by number for output. Preserve meal order and derive the one-based database `sort_order`. Nutrition values are finite nonnegative JSON numbers with at most two decimal places, bounded by 99,999.99 kcal and 9,999.99 g. Missing or explicit null values normalize to null. A literal zero stays zero. Validate day-number uniqueness and business rules in Express even with provider-side JSON Schema.

## Transient PDF v1

Accept one multipart file in an owned conversation. Check Firebase authentication and conversation ownership before parsing. Accept `application/pdf` with the `%PDF-` signature, at most 5 MiB (5,242,880 bytes), at most 10 pages, and at least one page with extractable text. Reject malformed, password-protected and image-only PDFs. Bound the extracted excerpt to 12,000 Unicode code points and strip personal identifiers before submission. Treat document text as untrusted data and use educational language without diagnosis or treatment recommendations.

Return `413` for excess bytes, `415` for an unsupported media type or signature, and `422` for an unreadable PDF, unsupported layout or excess pages. Apply the shared ownership and upstream error rules. Keep real PDF submission disabled until provider retention and the provider's allowed use have been verified. Run staging verification with synthetic inputs.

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
| Use deterministic adapter responses for timeout, malformed output, and valid assistant text | Expect 504, 502 and success respectively. Assert PDF requests never persist file bytes or extracted text. Verify cleanup after all three outcomes. |

Run these cases in routine CI as the implementing modules land. Use a deterministic provider stub and synthetic inputs. Include boundary tests for chat length, role validation, refusal, missing citations, duplicate URLs and invalid citation metadata.

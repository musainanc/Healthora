# AI Service Contract

**CMPE 331 / Healthora · Task 00 · U5**

The Express backend authenticates callers and enforces ownership and persistence rules. It calls the external AI/RAG service for generation. The client-facing HTTP conventions apply independently of the upstream protocol. [API contract](API_CONTRACT.md)

## Supported flows

| Flow | Express sends | AI service returns | Persistence |
| --- | --- | --- | --- |
| Normal chat | The user message and any conversation context needed for the reply. | Assistant text and genuine source metadata when available. | Store the user and assistant messages in the caller's `ai_conversations` and `ai_messages` records. |
| Structured 21-day plan proposal | The relevant profile, goal, and dietary context for generating a plan. | A structured proposal with exactly 21 numbered days and at least one planned meal per day. | Return a preview for review. Create `nutrition_plans`, `plan_days`, and `plan_meals` only after explicit user approval. Saving the plan does not activate it. |
| Transient blood-test PDF explanation | A PDF for processing within the request. | An assistant explanation as text. | Persist only the explanation as an `assistant` message. Delete temporary PDF copies immediately after processing, including on failure. The upstream service must also treat the file as transient. |

Express validates upstream responses before returning a proposal or persisting generated content. Missing meal nutrition values remain `null`. Source references, when supplied, must describe genuine sources. Upstream failures and timeouts use the shared `502` and `504` responses.

## Pending AI team agreement

| Item | Details to confirm before U5 implementation |
| --- | --- |
| Endpoint and authentication | Service URL, route and method per flow, and server-to-server authentication. |
| Plan payload | Exact 21-day JSON schema, required and nullable fields, and units. |
| PDF limits | Maximum upload size and page count, and their enforcement on both services. |
| Timeout | Upstream deadline for each flow and the handling of timeout responses. |
| Source references | Metadata structure and mapping to `ai_messages.source_references`. |

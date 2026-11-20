# Healthora Revision 2 data-flow diagrams

The context and Level 1 diagrams show data exchanged by Healthora. Rectangles are external entities, rounded nodes are processes, and cylinders are logical stores. D1 through D4 group the nine PostgreSQL tables. D5 represents the external AI service's retrieval index. [PostgreSQL data model](../../backend/DATA_MODEL.md) · [E-R diagram](../data/er-diagram.puml)

## Context diagram (process 0)

```mermaid
flowchart LR
 U[Visitor / authenticated user]
 F[Firebase Authentication]
 L[External AI service]
 K[Approved knowledge sources]
 H([0 · Healthora])
 U -->|Credentials, sign-out request, ID token, profile and goal inputs, metric and weight requests, plan requests and approvals, calendar dates, check-in answers, questions and PDF upload| H
 H -->|Session or access outcome, profile and metrics, weight trend and goal progress, plan preview and status, planned meals, check-in and streak, assistant replies, errors and retry status| U
 H -->|Registration or sign-in credentials, token for verification, sign-out request| F
 F -->|ID token, verified identity or authentication error, sign-out outcome| H
 H -->|AI requests with bounded owned context, request-scoped PDF text, retrieval queries and approved index content| L
 L -->|Plan proposals, PDF interpretations, chat replies, approved passages and genuine source metadata, or service failure| H
 K -->|Approved health and nutrition documents and provenance| H
```

## Level 1 decomposition

```mermaid
flowchart TB
 U[Visitor / authenticated user]
 F[Firebase Authentication]
 L[External AI service]
 K[Approved knowledge sources]
 P1([1.0 · Establish identity and access])
 P2([2.0 · Manage profile, active goal and on-demand metrics])
 P3([3.0 · Manage 21-day cyclic plans, calendar and adherence check-ins])
 P4([4.0 · Generate AI plans, transient PDF insights and chat replies])
 P5([5.0 · Ingest approved knowledge])
 D1[(D1 · Users, profiles & weight goals)]
 D2[(D2 · Weight measurements)]
 D3[(D3 · 21-day cyclic plans & check-ins)]
 D4[(D4 · Assistant conversations & messages)]
 D5[(D5 · Approved knowledge retrieval index)]
 U -->|Credentials, sign-out request or protected-request ID token| P1
 P1 -->|Registration or sign-in credentials, token for verification, sign-out request| F
 F -->|ID token, verified identity or authentication error, sign-out outcome| P1
 P1 -->|Application account keyed by verified Firebase UID| D1
 D1 -->|Caller account and application user ID| P1
 P1 -->|Session or access outcome| U
 P1 -->|Verified caller| P2
 P1 -->|Verified caller| P3
 P1 -->|Verified caller| P4
 U -->|Profile and goal inputs, metric query, optional timestamped weight and trend query| P2
 P2 -->|Validated profile and active goal with starting values| D1
 D1 -->|Owned profile and active goal| P2
 P2 -->|Validated weight measurement| D2
 D2 -->|Owned latest weight and chronological measurements| P2
 P2 -->|Profile or onboarding state, current metrics, goal progress, weight trend or validation errors| U
 U -->|Proposal approval, save request ID, activation or archive request, calendar date, Yes or No check-in| P3
 D1 -->|Caller ownership and active goal context| P3
 P3 -->|Approved plan, generation snapshot, 21 days and meals, lifecycle updates and daily check-in upsert| D3
 D3 -->|Owned effective plan, planned meals and dated check-ins across plans| P3
 P3 -->|Plan save or lifecycle status, planned meals, check-in state, read-time streak or conflict| U
 U -->|Plan proposal request, chat question or PDF upload in owned conversation| P4
 D1 -->|Owned profile, preferences and active goal| P4
 D2 -->|Latest owned weight for on-demand metrics| P4
 D3 -->|Applicable active plan context| P4
 D4 -->|Owned thread, relevant ordered history and prior request messages| P4
 P4 -->|Owned conversation and ordered chat messages, or PDF interpretation and disclaimer as assistant text| D4
 P4 -->|Approved knowledge retrieval query| D5
 D5 -->|Relevant approved passages and genuine source metadata| P4
 P4 -->|AI request, bounded owned context, relevant passages and transient extracted PDF text| L
 L -->|Plan proposal, educational PDF interpretation or chat reply with genuine sources when supplied, or service failure| P4
 P4 -->|Validated proposal and generation snapshot for an approved save| P3
 P4 -->|Validated proposal preview, assistant reply or retryable upstream error| U
 K -->|Approved health and nutrition documents and provenance| P5
 P5 -->|Validated passages, embeddings and source metadata| D5
```

## Stores and ownership

| Logical store | PostgreSQL tables or external location |
| --- | --- |
| D1 · Users, profiles & weight goals | `app_users`, `user_profiles` |
| D2 · Weight measurements | `weight_measurements` |
| D3 · 21-day cyclic plans & check-ins | `nutrition_plans`, `plan_days`, `plan_meals`, `plan_check_ins` |
| D4 · Assistant conversations & messages | `ai_conversations`, `ai_messages` |
| D5 · Approved knowledge retrieval index | External AI/RAG service |

All personal-store access uses the caller resolved from the verified Firebase ID token. Profile, weight, plan, check-in and conversation rows are owned directly. Plan days, meals and messages inherit ownership from their parent. The composite check-in foreign key enforces that the plan belongs to the same user.

## Balance and traceability

Level 1 preserves the context diagram's external exchanges. The external AI service exchange includes D5's logical retrieval and indexing flows alongside the generation flows. The user submits proposal requests to process 4.0 and approves a validated preview for saving through process 3.0. Process 3.0 writes the approved plan and its 21 days and meals in one transaction.

| Process | Models | Requirements |
| --- | --- | --- |
| 1.0 Establish identity and access | UC-01 | FR-01–03 |
| 2.0 Manage profile, active goal and on-demand metrics | UC-02–05 | FR-04–12, FR-32 |
| 3.0 Manage 21-day cyclic plans, calendar and adherence check-ins | UC-05–07 | FR-08, FR-13–18 |
| 4.0 Generate AI plans, transient PDF insights and chat replies | UC-06, UC-08–09 | FR-08, FR-14, FR-19–29 |
| 5.0 Ingest approved knowledge | BP-10 | FR-25, FR-29, ARC-06, NFR-09 |

Plan effective dates, cycle mapping and daily check-ins use `Europe/Istanbul`. The calendar reuses days 1 through 21. Process 3.0 derives adherence streaks at read time from consecutive Yes answers across plan boundaries.

Process 4.0 extracts PDF text within the request. Both services discard extraction data and immediately delete any temporary copy after success or failure, with zero PDF file retention. The only retained PDF-derived content is the educational interpretation and its disclaimer in `ai_messages` as assistant text.

[Context SVG](dfd-context.svg) · [Context PNG](dfd-context.png) · [Level 1 SVG](dfd-level-1.svg) · [Level 1 PNG](dfd-level-1.png)

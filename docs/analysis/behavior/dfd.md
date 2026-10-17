# Healthora data-flow diagrams

These logical DFDs complement the activity diagrams. Rectangles are external entities, rounded nodes are processes, and cylinders are logical stores. Every arrow names data, not control flow. Stores describe required information, including unresolved schema gaps D-01–D-08; they do not claim those tables already exist. PostgreSQL is inside Healthora; Firebase Authentication and the LLM service are outside it.

## Context diagram (process 0)

```mermaid
flowchart LR
 U[Visitor / authenticated user]
 F[Firebase Authentication]
 L[External LLM service]
 K[Approved knowledge sources]
 H([0 · Healthora])
 U -->|Credentials; profile and goal inputs; dated meals, weights and blood values; history queries; questions; plan approval| H
 H -->|Session status; validation errors; metrics; dated history; educational answers; plan proposals and save status| U
 H -->|Authentication request; identity token for verification| F
 F -->|Identity token; verified identity or rejection| H
 H -->|Bounded owned context, retrieved passages and generation request| L
 L -->|Generated answer / plan or service failure| H
 K -->|Approved documents and provenance| H
```

## Level 1 decomposition

```mermaid
flowchart TB
 U[Visitor / authenticated user]
 F[Firebase Authentication]
 L[External LLM service]
 K[Approved knowledge sources]
 P1([1.0 · Establish identity and access])
 P2([2.0 · Manage profile, goals and metrics])
 P3([3.0 · Maintain logs and review history])
 P4([4.0 · Generate educational assistance and plans])
 P5([5.0 · Ingest approved knowledge])
 D1[(D1 · Identity links, profiles and goals)]
 D2[(D2 · Actual meals, nutrients and dated weights)]
 D3[(D3 · Blood results and reference metadata)]
 D4[(D4 · Saved 21-day diet plans)]
 D5[(D5 · Approved passages, provenance and retrieval index)]
 U -->|Credentials / session token| P1
 P1 -->|Authentication request / verification token| F
 F -->|Identity token / verified identity / rejection| P1
 P1 -->|Verified identity link| D1
 D1 -->|Existing identity link| P1
 P1 -->|Session status / access error| U
 P1 -->|Verified principal| P2
 P1 -->|Verified principal| P3
 P1 -->|Verified principal| P4
 U -->|Profile, goal inputs; metric query| P2
 P2 -->|Validated profile and goal| D1
 D1 -->|Owned profile and active goal| P2
 P2 -->|Dated profile weight| D2
 D2 -->|Applicable owned weight| P2
 P2 -->|Metrics, target, validation / save status| U
 U -->|Meal mutations; weights; blood entries; date / progress queries| P3
 P3 -->|Validated actual meals, nutrients and weights| D2
 D2 -->|Owned dated logs| P3
 P3 -->|Validated owned blood result| D3
 D3 -->|Owned results and compatible reference metadata| P3
 D1 -->|Owned profile and applicable goal| P3
 P3 -->|Calendar history, totals, trends, flags; validation / save status| U
 U -->|Question; result explanation query; plan request / approval| P4
 D1 -->|Owned profile and goal context| P4
 D2 -->|Owned nutrition totals and weight history| P4
 D3 -->|Selected owned result and reference metadata| P4
 D5 -->|Relevant approved passages and source metadata| P4
 D4 -->|Owned saved plan history| P4
 P4 -->|Bounded context, passages and generation request| L
 L -->|Generated answer / plan or service failure| P4
 P4 -->|Explicitly approved, validated complete plan| D4
 P4 -->|Educational response, plan proposal / history, save status or fallback| U
 K -->|Approved documents and provenance| P5
 P5 -->|Validated chunks, embeddings and source metadata| D5
```

## Balance, traceability and constraints

The context boundary's user, Firebase, LLM and source exchanges are preserved in Level 1. Internal principal and store flows are introduced only in the decomposition. Credentials flow to authentication only; personal records reach the LLM only through process 4.0 after ownership checks. The diagrams aggregate success/error payloads and do not imply an order of execution; the activity diagrams define decisions, retries and failures.

| Process / store | Existing behavior / requirements | Data-model follow-up |
|---|---|---|
| 1.0 / D1 identity | UC-01; FR-01–03 | D-01 |
| 2.0 / D1 profile and goals, D2 weights | UC-02–04; FR-04–10, FR-32 | D-02–03 |
| 3.0 / D2 actual consumption and weights | UC-05–07; FR-11–16, FR-18 | D-04–05 |
| 3.0 / D3 results and references | UC-08; FR-19–21 | D-06 |
| 4.0 / D4 plans | UC-09–10, BP-11; FR-17, FR-22–30 | D-07–08 |
| 5.0 / D5 knowledge | BP-12; FR-25, FR-29 | D-07 |

Owner filtering applies to all personal-store reads and writes. A planned meal in D4 is never an actual meal in D2. AI failure creates no saved plan; explicit approval and aggregate validation precede persistence. Source ingestion is internal, with no new administrator UI. Reference flags are educational, not diagnoses. Conversation storage is deliberately unspecified pending retention decisions.

View these Mermaid blocks in a Markdown viewer with Mermaid support. Editable source is this file; the companion `dfd-context.svg` and `dfd-level-1.svg` are offline review views of the same flows.

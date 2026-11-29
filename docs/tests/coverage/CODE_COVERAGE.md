# Code coverage

Measured on `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) (2026-11-29) by the `coverage` job of the [SonarQube workflow](https://github.com/musainanc/Healthora/actions/runs/46246224940). The raw per-file summaries from that run are stored in [`ci-c7616ac/`](ci-c7616ac/). [`revision.txt`](ci-c7616ac/revision.txt) records the full commit SHA.

## Metrics and tools

| Metric | Definition | Use |
| --- | --- | --- |
| Line coverage | Executable source lines run at least once by the tests | Headline value, imported into SonarQube Cloud |
| Statement coverage | JavaScript statements executed | Finer than lines for multi-statement lines |
| Branch coverage | Both outcomes of each `if`, ternary, `&&`/`||` and `switch` case taken | Detects untested error and edge paths |
| Function coverage | Functions called at least once | Detects unused or untested helpers |
| Coverage on New Code | Line and branch coverage of lines changed in the SonarQube new-code period or in a PR | Quality Gate condition, at least 80% |
| Requirements coverage | Requirement IDs linked to at least one passing test | Reported in the [traceability matrix](TRACEABILITY_MATRIX.md#requirements-coverage) |

The coverage generator in [`tools/coverage/report.mjs`](../../../tools/coverage/report.mjs) produces three LCOV reports:

- **Frontend** (`src/`): Vitest with the V8 provider measures the component and authentication suites. c8 measures the `node:test` dashboard, localization and bundle suites. The two maps are merged with `istanbul-lib-coverage`. Test files are excluded.
- **Backend** (`backend/src/`): c8 with `--all` wraps `npm --prefix backend test`. Every source file is counted, including files the unit suite never loads.
- **Tooling** (`tools/coverage/report.mjs`): c8 measures the generator's own tests.

SonarQube Cloud imports all three LCOV files. The workflow checks that `revision.txt` equals the analyzed checkout, which ensures that coverage and analysis describe the same commit.

## Results at `c7616ac`

| Scope | Lines | Statements | Branches | Functions |
| --- | ---: | ---: | ---: | ---: |
| Frontend | **86.96%** (2615/3007) | 81.73% (2958/3619) | 75.94% (1503/1979) | 74.45% (443/595) |
| Backend | **88.29%** (3826/4333) | 88.29% (3826/4333) | 87.15% (1439/1651) | 92.21% (237/257) |
| Combined | **87.75%** (6441/7340) | 85.31% (6784/7952) | 81.05% (2942/3630) | 79.81% (680/852) |
| SonarQube new code on `main` | **88.7%** | | | |

The values come from 148 Vitest tests, 21 frontend `node:test` tests and 226 backend unit tests. The 43 PostgreSQL integration tests, the 25 end-to-end tests and the 13 browser tests run in separate jobs and are not part of these numbers. The tests added later (credential checks, citation and lab-table characterization tests in PR #122) are measured by those PRs' own `coverage` jobs.

## What the numbers mean and why they differ

- **Line vs statement.** A line counts as covered if any code on it ran. A statement counts separately even when several share one line, which is common in JSX and in chained expressions. The frontend therefore has more statements than lines (3619 vs 3007) and a lower statement percentage (81.73% vs 86.96%). In the backend, c8 reports V8 line ranges, so lines and statements are the same number.
- **Branch.** Every decision has two or more outcomes, and each must be taken at least once. Branch coverage is usually the lowest metric because error paths, fallbacks and `??` defaults need dedicated tests. Backend branches (87.15%) are close to backend lines because the validation and error paths have explicit tests. Frontend branches (75.94%) are lower because some UI states (rare recovery paths in the chat, onboarding variants) are covered mainly by browser and E2E tests, which are not in LCOV.
- **Function.** Functions called at least once. It is highest in the backend (92.21%), where nearly every service and route handler is exercised. It is lowest in the frontend (74.45%), where small inline event handlers count as functions.
- **Combined.** Covered items from both reports added together, divided by all items from both. It is not an average of the two percentages: the backend has more lines (4333 vs 3007), so it weighs more in the combined 87.75%.
- **SonarQube "Coverage on New Code" (88.7%).** This is a different measurement. It counts only lines added or changed in the new-code period, and SonarQube's coverage formula merges lines and branches: (condition outcomes taken + covered lines) / (2 × conditions + executable lines). Because new code is written together with its tests, it scores higher than the whole codebase. The Quality Gate checks this number (≥ 80%).

## Progress across the project

| Measurement | Frontend lines | Frontend branches | Backend lines | Backend branches | New-code coverage on `main` |
| --- | ---: | ---: | ---: | ---: | ---: |
| T04 local baseline at `e43f3ce` (2026-11-22) | 50.21% | 68.01% | 64.83% | 82.32% | |
| First `main` analysis at `627d37d` (2026-11-22) | | | | | 44.2% (gate failed) |
| `main` at `733e5a5` (2026-11-23) | | | | | 78.0% (gate failed) |
| `main` at `e98c988` (2026-11-24) | | | | | 79.6% (gate failed) |
| `main` from `246cb69` (2026-11-25) | | | | | above 80% (condition passed) |
| `main` at `b3811d9` (2026-11-26) | 83.84% | 74.63% | 86.31% | 86.07% | 87.5% (gate passed) |
| `main` at `c7616ac` (2026-11-29) | 86.96% | 75.94% | 88.29% | 87.15% | 88.7% (gate passed) |

Frontend line coverage rose by 36.8 percentage points and backend line coverage by 23.5 points after T04. Most of the increase came from tests delivered with feature tasks G07–G31, because every feature PR had to keep new-code coverage above the Quality Gate threshold.

## Interpreting the remaining gaps

| File | Lines | Reason | Where the behavior is verified |
| --- | ---: | --- | --- |
| `backend/src/db/migrate.js` | 0% | Migration runner. It runs as a separate process before tests. | Every SQL, E2E and security job runs it against a fresh PostgreSQL database. `schema.test.js` checks the ledger checksums. |
| `backend/src/db/pool.js`, `backend/src/server.js` | 21% and 32% | Production connection and process bootstrap. Unit tests inject a pool and start Express directly. | `server.test.js` covers startup validation. The SQL and E2E suites use the real pool. |
| `backend/src/repositories/profile-weights.repository.js` | 41% | SQL repository. Unit tests replace it with test doubles. | `backend/integration-tests/profile-weights.js` runs it against PostgreSQL. |
| `backend/src/repositories/chat.repository.js` | 63% | SQL repository with replay, pagination and the pinned lab-reply lookup | `backend/integration-tests/chat.js` (11 tests) |
| `src/components/AssistantChat.jsx` | 45% | Large component with many recovery branches | Component tests in `AssistantChat.test.jsx` and `AssistantChatPdf.test.jsx`, plus `tests/e2e/chat.spec.js` and `pdf-upload.spec.js` |
| `src/services/apiClient.js`, `src/services/chatApi.js` | 65% and 67% | Network retry and abort paths | `apiClient.test.js` and every E2E journey, which uses the real client against Express |
| `src/main.jsx` | 0% | One-line React entry point | Loaded by every browser and E2E test |

Most uncovered lines are in database and process code that unit tests replace by design. The integration, browser and E2E suites run that code, but their coverage is not added to the LCOV reports. The real coverage of the running system is therefore higher than the unit-level figures above. Unit-level coverage of the core business logic is above 95% of lines: health metrics, nutrition targets, plan proposal and validation, check-ins, PDF reading and lab output, and the Gemini adapter (see the per-file summaries).

## Reproduce locally

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix backend
npm ci --ignore-scripts --prefix tools/coverage
npm run report --prefix tools/coverage -- "$(git rev-parse HEAD)"
```

Reports are written to `tools/coverage/reports/{frontend,backend,tooling}/`. See [SONARQUBE.md](../../testing/SONARQUBE.md#local-coverage-verification).

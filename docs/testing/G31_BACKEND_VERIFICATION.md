# G31 Backend verification

[Issue #62](https://github.com/musainanc/Healthora/issues/62) · Tested revision `8bfef481615d34842cf1a26663cf99eddce7ff65`

The verification used synthetic accounts, a disposable loopback PostgreSQL 18 database, and deterministic Firebase and AI test doubles.

## Results

| Command | Result |
| --- | --- |
| `npm.cmd test --prefix backend` | 186 passed, 0 failed. |
| `npm.cmd run test:integration:setup --prefix backend` | Applied `001_v2_nine_table_schema.sql`. |
| `npm.cmd run test:integration --prefix backend` | 40 passed, 0 failed. |
| T05 `backend-integration` on GitHub Actions | [Passed on the tested main revision](https://github.com/musainanc/Healthora/actions/runs/45602924558). |

| G31 scenario | Observed result and test |
| --- | --- |
| Two-account ownership | **Passed.** SQL sessions for both identities see their own plan, check-in and message records. API checks cover owned profiles and weight history, as well as rejection of foreign plan and conversation access. [RLS](../../backend/test/integration/schema.test.js), [profiles and weights](../../backend/integration-tests/profile-weights.js), [plans](../../backend/integration-tests/plans.js), [chat](../../backend/integration-tests/chat.js). |
| Duplicate plan save | **Passed.** Concurrent duplicate submissions returned 200 and 201 with the same saved plan. [Plans](../../backend/integration-tests/plans.js). |
| Multiple answers on the same date | **Passed.** Yes followed by No and a repeated No updated one row for the current Istanbul date and preserved the historical answer. [Check-ins](../../backend/test/integration/check-ins.test.js). |
| Activation and check-in conflicts | **Passed.** SQL tests cover both lock acquisition orders. A stale date or plan precondition returns 409. Activation after an existing answer preserves the old plan and answer for today and starts the replacement the next Istanbul day. [Check-ins](../../backend/test/integration/check-ins.test.js), [plans](../../backend/integration-tests/plans.js). |
| Calendar cycle and archived history | **Passed.** Days 21, 22, and 43 resolve to plan days 21, 1, and 1. The archived plan's dates and answers remain visible, and the replacement starts on its effective date. [Plans](../../backend/integration-tests/plans.js). |
| Invalid input, invalid token, AI timeout | **Passed.** Protected routes reject missing and expired tokens before parsing or database work, invalid token errors map to 401, invalid input is rejected, and a simulated provider timeout returns 504 `AI_TIMEOUT` with a failed assistant turn recorded. [API contract tests](../../backend/test/app-contract.test.js), [auth](../../backend/test/auth.test.js), [check-ins](../../backend/test/integration/check-ins.test.js), [chat](../../backend/integration-tests/chat.js). |
| Failed database transaction | **Passed.** Committing an incomplete plan failed and PostgreSQL retained zero synthetic account, plan, day, and meal rows from the transaction. [Schema](../../backend/test/integration/schema.test.js). |

The older H-23 Scrum backlog text expects activation itself to return 409 after a same-day answer. The current [API contract](../backend/API_CONTRACT.md) and [backend decisions](../backend/DECISIONS.md) specify a successful switch effective the following Istanbul day. The results above use those contracts.

## T09 security evidence

| Scenario | G31 evidence |
| --- | --- |
| Firebase authentication, ownership, caller-supplied ownership fields, and 401/404 boundaries | **Passed in the existing backend and SQL suites.** See the authentication and ownership rows above. |
| Synthetic PDF handling and AI request quotas | **Passed in the existing SQL suite.** The PDF tests verify owned-thread handling, no PDF or raw text persistence, and quota rejection before reading the upload or creating a turn. [PDF suite](../../backend/integration-tests/pdf-insights.js), [chat suite](../../backend/integration-tests/chat.js). |
| SQL injection, XSS, dependency and secret scans, penetration testing | **Completed in [T09 / #60](https://github.com/musainanc/Healthora/issues/60)** ([PR #112](https://github.com/musainanc/Healthora/pull/112)). See the [security report](SECURITY_REPORT.md) and the [ZAP penetration test](../tests/non-func-tests/zap-2026-11-26/README.md). |

## Manual confirmation

The task owner asked us to accept the expected manual outcomes for the two-account ownership, duplicate plan save, same-day check-in update, plan activation after a check-in, archived plan history, invalid input, invalid token, and AI timeout scenarios. This is owner attestation. The day 21, 22, and 43 cycle and the failed-transaction rollback are supported by the automated PostgreSQL results above.

# Healthora implementation Kanban

[Full G/T task definitions](../../g%C3%B6rev%20listesi%20testli.md) · [Scrum workflow](SCRUM.md) · [Sprint backlog and G/T mappings](SCRUM_BACKLOG.md)

Use the [live GitHub workflow](GITHUB_TASK_WORKFLOW.md) when reporting or claiming work. This file supplies dependency and ordering information. Issues and PRs carry current execution status.

Reconciled with GitHub issues, pull requests targeting `main`, and remote branches on 2026-11-23. GitHub Projects status requires separate access. Use the Scrum backlog for sprint and priority, then the G/T source order for ties.

| Ready | In Progress | In Review | Done | Not planned | Blocked |
| --- | --- | --- | --- | --- | --- |
| G20 | G22, G26 | G21 | H1, U1, G01, G02, G06, T02, T05, T01, G03, G04, G05, G07, G08, G10, G11, G12, G09, G13, G15, G14, T06, T04, G19, G17, G18, G16 | T03 | See the dependency queue |

## Done

| Foundation | Evidence |
| --- | --- |
| H1 | The [agent contribution guide](../../.AGENTS/AGENTS.md) records schema deployment. The migration is present under `database/migrations/`. |
| U1 | The same guide records Express/DB startup and health/readiness verification. The server, migration runner and smoke tests are present under `backend/`. |
| G01 | [Issue #23](https://github.com/musainanc/Healthora/issues/23) closed as completed after [PR #69](https://github.com/musainanc/Healthora/pull/69) merged into `main` on 2026-11-21. The [baseline report](../backend/G01_BASELINE.md) records the checks, limitations, and team-confirmed hosted catalog result. |
| G02 | [Issue #26](https://github.com/musainanc/Healthora/issues/26) closed as completed after [PR #70](https://github.com/musainanc/Healthora/pull/70) merged into `main`. Independent verification passed 32 frontend and 3 backend tests and the production build. Lint exited 0 with two existing warnings. |
| G06 | [Issue #33](https://github.com/musainanc/Healthora/issues/33) closed as completed after [PR #77](https://github.com/musainanc/Healthora/pull/77) merged into `main`. Both staging probes returned HTTP 200, and the project owner confirmed the deployed migration file is readable and the staging configuration works. |
| T02 | [Issue #25](https://github.com/musainanc/Healthora/issues/25) closed as completed after [PR #78](https://github.com/musainanc/Healthora/pull/78) merged into `main` at `45ec225`. Both PR checks passed. The [intentional failure](https://github.com/musainanc/Healthora/actions/runs/44935917135) and [recovery](https://github.com/musainanc/Healthora/actions/runs/44936012782) verified that CI rejects a failing frontend test and passes after its removal. |
| T05 | [Issue #29](https://github.com/musainanc/Healthora/issues/29) assigned to @EgeTimor closed as completed after [PR #84](https://github.com/musainanc/Healthora/pull/84) merged into `main` at `afd4b6a` on 2026-11-22. Prerequisites: `G01`, `T02`. [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45018933205) passed 15 isolated tests after the port and database marker fixes in `8de9430`. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45018933282) passed 72 frontend and 18 backend tests, lint, and build. |
| T01 | Issue [#24](https://github.com/musainanc/Healthora/issues/24) closed as completed after [PR #72](https://github.com/musainanc/Healthora/pull/72) merged into `main` on 2026-11-21. Resolved the package.json conflict. 40 frontend, 12 backend and 3 Playwright tests passed. Lint, build and requirements traceability passed. |
| G03 | Issue [#30](https://github.com/musainanc/Healthora/issues/30) closed as completed after [PR #73](https://github.com/musainanc/Healthora/pull/73) merged into `main` on 2026-11-21. 38 frontend and 9 backend tests passed, plus an isolated PostgreSQL 18 integration test. Build passed and lint exited 0 with two existing warnings. |
| G04 | Issue [#31](https://github.com/musainanc/Healthora/issues/31) closed as completed after [PR #74](https://github.com/musainanc/Healthora/pull/74) merged into `main` on 2026-11-21. Session-isolation review fixes submitted. 70 frontend and 12 backend tests passed. Build and requirements traceability passed. Lint exited 0 with two existing warnings. |
| G05 | [Issue #32](https://github.com/musainanc/Healthora/issues/32) closed as completed after [PR #83](https://github.com/musainanc/Healthora/pull/83) merged at `1b0ae3c` on 2026-11-22. The AI lead verified synthetic Gemini chat and 21-day plan output. [Independent review](https://github.com/musainanc/Healthora/pull/83#pullrequestreview-6011952403) verified the four fixes in `3e3be37`. [CI](https://github.com/musainanc/Healthora/actions/runs/45015755110) passed 72 frontend and 17 backend tests, and [Chat SQL](https://github.com/musainanc/Healthora/actions/runs/45015755120) passed 6 tests. |
| G07 | Issue [#34](https://github.com/musainanc/Healthora/issues/34) closed as completed after [PR #71](https://github.com/musainanc/Healthora/pull/71) merged into `main` on 2026-11-21. 37 frontend, 2 Chromium, and 3 backend tests passed. Build passed and lint exited 0 with two existing warnings. |
| G08 | Issue [#35](https://github.com/musainanc/Healthora/issues/35) closed as completed after [PR #75](https://github.com/musainanc/Healthora/pull/75) merged into `main` on 2026-11-21. Passed 38 frontend, 15 backend and 2 isolated PostgreSQL tests. Build passed and lint exited 0 with two existing warnings. Review feedback addressed in 7bd5b0a. |
| G10 | [Issue #37](https://github.com/musainanc/Healthora/issues/37) closed as completed after [PR #82](https://github.com/musainanc/Healthora/pull/82) merged into `main` at `33be946` on 2026-11-22. [CI](https://github.com/musainanc/Healthora/actions/runs/45006257143) and [Chat SQL](https://github.com/musainanc/Healthora/actions/runs/45006257203) passed. Independent local verification passed 72 frontend, 17 backend and 8 PostgreSQL integration tests. |
| G11 | [Issue #38](https://github.com/musainanc/Healthora/issues/38) closed as completed after [PR #79](https://github.com/musainanc/Healthora/pull/79) merged into main on 2026-11-21. [Frontend and backend CI](https://github.com/musainanc/Healthora/actions/runs/44940459619) passed. Independent local verification passed 72 frontend, 15 backend and 5 Chromium tests, including 2 onboarding scenarios. |
| G12 | [Issue #40](https://github.com/musainanc/Healthora/issues/40) closed as completed after [PR #85](https://github.com/musainanc/Healthora/pull/85) merged at `de4f9fb`. [Independent review](https://github.com/musainanc/Healthora/pull/85#pullrequestreview-6012146209) verified the shared PostgreSQL run with 16 passing tests, including H4 goal persistence, owner isolation, metrics, and published plan preservation. [SQL CI](https://github.com/musainanc/Healthora/actions/runs/45020921161/job/137203414393) · [Frontend and backend CI](https://github.com/musainanc/Healthora/actions/runs/45020921243) |
| G09 | [PR #88](https://github.com/musainanc/Healthora/pull/88) merged into `main` at `9a5cae6` on 2026-11-22. [Issue #36](https://github.com/musainanc/Healthora/issues/36) is closed as completed. Prerequisites: `G03`, `G05/plan JSON`. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45026530987) passed with 41 backend tests and frontend lint, test, and build. [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45026530997) passed 17 tests, including plan persistence, activation, and check-in history. G18 owns dietary compliance verification. |
| G13 | [Issue #41](https://github.com/musainanc/Healthora/issues/41) closed as completed after [PR #89](https://github.com/musainanc/Healthora/pull/89) merged into `main` at `afb688e` on 2026-11-22. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45029536481) passed. [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45029536449) passed all 19 tests, including cycle reuse and calendar history before and after HTTP plan activation. |
| G15 | [PR #86](https://github.com/musainanc/Healthora/pull/86) merged into `main` at `b608449` on 2026-11-22. [Issue #43](https://github.com/musainanc/Healthora/issues/43) is closed as completed. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45040139084) and [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45040139113) passed on `739c44d`, including the Turkish calorie-needs regression. The project owner confirmed the live Railway preview smoke test with the approved nutrition corpus. |
| T06 | [Issue #39](https://github.com/musainanc/Healthora/issues/39) closed as completed after [PR #80](https://github.com/musainanc/Healthora/pull/80) merged into main at adc6b6f on 2026-11-22. [Application and Chromium E2E CI](https://github.com/musainanc/Healthora/actions/runs/45042622925), [dashboard browser CI](https://github.com/musainanc/Healthora/actions/runs/45042622955), and [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45042622892) passed on 4fd41d0. |
| G14 | @musainanc · [#42](https://github.com/musainanc/Healthora/issues/42). [PR #90](https://github.com/musainanc/Healthora/pull/90) merged via `7409592`. Reviewed `f226af7` and verified that clearing the last excluded food removes the empty key while preserving other preferences. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45040604917), [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45040604888), and [Chromium CI](https://github.com/musainanc/Healthora/actions/runs/45040604851) passed. |
| T04 | [Issue #28](https://github.com/musainanc/Healthora/issues/28) closed as completed after [PR #87](https://github.com/musainanc/Healthora/pull/87) merged into `main` at `627d37d`. The [PR Quality Gate](https://github.com/musainanc/Healthora/actions/runs/45054850200) passed with 94.9% new-code coverage and 0 new dependency risks. Application, PostgreSQL and browser checks passed on the merge commit. The [first main analysis](https://github.com/musainanc/Healthora/actions/runs/45061349087) ran and reported a failed Quality Gate. Review the failed conditions in the [main dashboard](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main) before accepting T10. |
| G19 | @Sathiyat96 · [Issue #47](https://github.com/musainanc/Healthora/issues/47) closed as completed after [PR #93](https://github.com/musainanc/Healthora/pull/93) merged into `main` at `356a766` on 2026-11-23. Independent verification on `89440be` passed 13 component tests, including the regression for a turn committed after the first history read. [Chromium CI](https://github.com/musainanc/Healthora/actions/runs/45153163527/job/137619382729) passed 4 tests and [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45153163550/job/137619382692) passed 22 tests. |
| G17 | @ilayydasenn · [Issue #45](https://github.com/musainanc/Healthora/issues/45) · Order 23. Prerequisites: `G07`, `G13`. [PR #95](https://github.com/musainanc/Healthora/pull/95) merged into `main` at `da35613` on 2026-11-23. Review verified same-month revalidation and archived-to-active meal selection. [Application and E2E CI](https://github.com/musainanc/Healthora/actions/runs/45156589375), [Chromium CI](https://github.com/musainanc/Healthora/actions/runs/45156589360), [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45156589712), and [SonarCloud](https://sonarcloud.io/dashboard?id=musainanc_Healthora&pullRequest=95) passed. |
| G18 | @musainanc · [Issue #46](https://github.com/musainanc/Healthora/issues/46) closed as completed after [PR #91](https://github.com/musainanc/Healthora/pull/91) merged into `main` at `49f5ec2` on 2026-11-23. [PR checks](https://github.com/musainanc/Healthora/pull/91/checks) passed at `79d9f48`, including application, PostgreSQL, browser, and SonarQube. Independent technical verification passed all six focused proposal tests. The project owner verified a synthetic 21-day Gemini preview with zero plan writes at `2bf0960`. |
| G16 | @EgeTimor · [Issue #44](https://github.com/musainanc/Healthora/issues/44) closed as completed after [PR #92](https://github.com/musainanc/Healthora/pull/92) merged into `main` at `61246ce` on 2026-11-23. Order 22. Prerequisites: `G03`, `G09`, `G13`. Independent verification on the combined tree passed 29 PostgreSQL, 59 backend, 95 frontend, 8 dashboard browser, and 6 E2E tests. [PostgreSQL CI](https://github.com/musainanc/Healthora/actions/runs/45158933760) passed the Istanbul midnight and 409 row preservation cases. [Application CI](https://github.com/musainanc/Healthora/actions/runs/45158933733), [dashboard browser CI](https://github.com/musainanc/Healthora/actions/runs/45158934793), and [SonarQube](https://github.com/musainanc/Healthora/actions/runs/45158933550) passed. |

## Not planned

| Order | Task | Title | Prerequisites | Source line | Owner and issue | Disposition |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | T03 | Pull request kalite kapısını zorunlu kıl ve branch koruması kur (Yeni: CI Enforcement) | `T02` | 160 | @EgeTimor · [#27](https://github.com/musainanc/Healthora/issues/27) | **Not planned**. The team chose to keep the current GitHub plan for the private repository and review `frontend-checks` and `backend-checks` manually before merging. The setup guide is retained in [closed PR #81](https://github.com/musainanc/Healthora/pull/81). |

## Ready

| Order | Task | Title | Prerequisites | Source line | Issue |
| --- | --- | --- | --- | --- | --- |
| 26 | G20 | Beslenme programı önizleme, kaydetme ve etkinleştirme ekranını oluştur | `G04`, `G09`, `G18` | 679 | [#48](https://github.com/musainanc/Healthora/issues/48) |

## In Progress and In Review

Record the task ID, owner, branch or PR, shared files and the next step here when work enters either state.

| Order | Task | Title | Prerequisites | Source line | Owner and issue | Evidence and next step |
| --- | --- | --- | --- | --- | --- | --- |
| 27 | G21 | Takvimin günlük Evet/Hayır işlemini backend'e bağla | `G04`, `G16`, `G17` | 702 | @EgeTimor · [#49](https://github.com/musainanc/Healthora/issues/49) | **In Review** · `task/issue-49-g21` · [PR #96](https://github.com/musainanc/Healthora/pull/96). First [application and E2E](https://github.com/musainanc/Healthora/actions/runs/45164686975), [PostgreSQL](https://github.com/musainanc/Healthora/actions/runs/45164686981), [dashboard Chromium](https://github.com/musainanc/Healthora/actions/runs/45164687034), and [SonarQube](https://github.com/musainanc/Healthora/actions/runs/45164686948) checks passed on `4e1933a`. Human review is pending. |
| 28 | G22 | Streak ve kilo ilerlemesi backend'ini geliştir (H6) | `G12`, `G16` | 725 | @Sathiyat96 · [#50](https://github.com/musainanc/Healthora/issues/50) | **In Progress** · `task/issue-50-g22` · [PR #97](https://github.com/musainanc/Healthora/pull/97) · Application, PostgreSQL and Chromium checks passed. Improve unit coverage for the [SonarQube quality gate](https://sonarcloud.io/dashboard?id=musainanc_Healthora&pullRequest=97). |
| 34 | G26 | Kan tahlili PDF açıklama backend'ini geliştir (U5 — PDF) | `G10`, `G15`, `G05/PDF` | 901 | @tahaufkun · [#56](https://github.com/musainanc/Healthora/issues/56) | **In Progress** · `task/issue-56-g26` · [PR #94](https://github.com/musainanc/Healthora/pull/94) · Draft. Local checks and GitHub SQL integration passed. Run the live Gemini smoke test with synthetic data in isolated preview before review. |

## Blocked by task dependencies

| Order | Task | Title | Prerequisites | Source line |
| --- | --- | --- | --- | --- |
| 29 | G23 | Tek dashboard API'sini oluştur (U6) | `G12`, `G13`, `G16`, `G22` | 748 |
| 30 | T07 | k6 ile backend performans testlerini ekle (Yeni: Performance Testing) | `G23`, `G06`, `T05` | 771 |
| 31 | G24 | Dashboard kartlarını gerçek backend verisine bağla | `G04`, `G07`, `G23` | 813 |
| 32 | T08 | Lighthouse CI ile frontend performansı ve erişilebilirliği ölç (Yeni: Frontend Performance Testing) | `G24`, `T02` | 835 |
| 33 | G25 | Görsel progress tracker ve kilo grafiğini geliştir | `G17`, `G21`, `G22`, `G24` | 878 |
| 35 | G27 | Chat ekranına PDF yükleme özelliğini ekle | `G19`, `G26` | 925 |
| 36 | G28 | AI güvenlik ve içerik kontrollerini tamamla | `G15`, `G18`, `G26` | 946 |
| 37 | G29 | Backend modüllerini tek Express uygulamasında birleştir | `G08`, `G09`, `G10`, `G12`, `G13`, `G15`, `G16`, `G18`, `G22`, `G23`, `G26` | 970 |
| 38 | T09 | Uygulama güvenliği, bağımlılık, secret ve OWASP kontrollerini ekle (Yeni: Security Testing) | `G28`, `G29`, `T04`, `T05` | 994 |
| 39 | G30 | Frontend ekranlarını tek uygulamada birleştir | `G11`, `G14`, `G19`, `G20`, `G21`, `G24`, `G25`, `G27` | 1026 |
| 40 | G31 | Backend sınır durumlarını ve veri güvenliğini test et | `G28`, `G29` | 1048 |
| 41 | G32 | Frontend uçtan uca kullanıcı testlerini yap | `G29`, `G30` | 1071 |
| 42 | G33 | Mobil tasarımı, erişilebilirliği ve son arayüz düzenlemelerini tamamla | `G30` | 1096 |
| 43 | T10 | Production öncesi zorunlu test ve kalite kapısını tamamla (Yeni: Release Quality Gate) | `T03`, `T04`, `T05`, `T06`, `T07`, `T08`, `T09`, `G31`, `G32`, `G33` | 1120 |
| 44 | G34 | Railway üretim dağıtımını tamamla (U7) | `G06`, `G29`, `G30`, `G31`, `G32`, `T10` | 1144 |
| 45 | G35 | Railway üzerinde gerçek uçtan uca testleri tamamla | `G33`, `G34` | 1170 |
| 46 | G36 | Son teslim ve yayın kontrolünü tamamla | `G31`, `G32`, `G33`, `G35` | 1195 |

## Parallel pull points

- Once G01 is Done, T01, G02, G06 and G07 can start independently. G06 also needs access to the Railway preview environment.
- Once G02 is Done, G03, G04 and G05 can start independently while the CI track continues. Once T01 is Done, T02 is eligible. T02 then unlocks T03 and T04 independently and unlocks T05 if G01 is Done.
- Once G03 is Done, G08 and G10 are eligible. G09 can join them once G05's plan JSON decision is verified.
- These are examples of tasks that can overlap. At each status change, check prerequisites per card, then check shared file ownership. Coordinate edits to `src/App.jsx`, `backend/src/app.js`, migrations, package manifests/lockfiles and shared workflows before concurrent work.

## Dependency and status updates

- T03 was closed as Not planned. Reviewers check the existing CI results before each merge. The team must confirm how [T10 / #65](https://github.com/musainanc/Healthora/issues/65) will satisfy its release criteria before the gate can be accepted.
- A slash marks a deliverable inside G05. Record verification of that deliverable on the board or linked issue. It can unlock its dependent task while the rest of G05 is open. G18 may reuse the G15 adapter if available. Coordinate who owns the adapter.
- T10 gates G34, as required by the release section of the source. T03 can start after T02. As the later SonarQube, integration and E2E checks become available, record their required-check enforcement before T10 is approved.
- The source task headings and dependency clauses govern the G/T implementation tasks. The older H/U names can vary across documents. Use the G/T IDs and the explicit Scrum cross-references for tracking.
- Pull one card per worker. Move it from its current section to the new section and keep its order, ID and prerequisites. Record evidence in the destination section. Use Ready for unclaimed, unfinished cards with verified task prerequisites and no active review. Use Blocked for unmet task prerequisites, In Progress for claimed implementation, In Review once remaining work is review/merge, and Done for accepted work with test evidence and a merged PR or equivalent accepted deliverable. Record external access and setup requirements with their next action as delivery notes. Keep the card eligible when it meets the Ready criteria.
- After any completion, recheck the affected dependents and move newly eligible cards to Ready. Update the summary row. When the live GitHub Project is accessible and in use, reconcile with its owner/status, issue links and PR evidence before claiming work. Keep multiple G/T references on an existing H-xx issue if it already covers them. Confirm completion against each G/T task's own acceptance criteria.

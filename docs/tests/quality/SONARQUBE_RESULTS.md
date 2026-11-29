# SonarQube analysis results and mitigation

Healthora's source code is analyzed by **SonarQube Cloud** on every pull request to `main` and every push to `main` ([T04](https://github.com/musainanc/Healthora/issues/28), [PR #87](https://github.com/musainanc/Healthora/pull/87)). This document records the results, the issues found, and how the high-severity issues were mitigated. Raw Quality Gate results copied from GitHub are in [sonarcloud-results-2026-11-29.md](sonarcloud-results-2026-11-29.md) (current) and [sonarcloud-results-2026-11-26.md](sonarcloud-results-2026-11-26.md) (history). Setup and scope are described in [SONARQUBE.md](../../testing/SONARQUBE.md).

## 1. Analysis setup

| Item | Configuration |
| --- | --- |
| Service | SonarQube Cloud, private project `musainanc_Healthora` ([dashboard](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main)) |
| Pipeline | [`.github/workflows/sonarqube.yml`](../../../.github/workflows/sonarqube.yml). The `coverage` job produces three LCOV reports. The `sonarqube` job runs the scanner and fails if the Quality Gate fails |
| Source scope | `src`, `backend/src`, `tools/coverage`, `.github/workflows` ([`sonar-project.properties`](../../../sonar-project.properties)) |
| Test scope | `src/**/*.test.*`, `tests/**`, `backend/test/**`, `backend/integration-tests/**`, coverage-tool tests |
| Excluded | Dependencies, build output, generated reports, binary assets |
| Quality Gate | Built-in Sonar way, evaluated on new code. The conditions reported for this project are coverage ≥ 80%, duplicated lines ≤ 3% and security rating A |
| Integrity check | The scan job verifies that the coverage artifact was produced for the same commit SHA before scanning |

## 2. Current result

**`main` at [`86d77e6`](https://github.com/musainanc/Healthora/commit/86d77e6010e90c1c29992fa48e15630c49432148) (2026-11-29), after [PR #122](https://github.com/musainanc/Healthora/pull/122): Quality Gate passed with 0 issues** ([check run](https://github.com/musainanc/Healthora/runs/141326582057))

| Measure | Value | Gate condition |
| --- | ---: | --- |
| Security hotspots to review | 0 | passed |
| Coverage on new code | 88.8% | ≥ 80%, passed |
| Duplication on new code | 0.4% | ≤ 3%, passed |
| Accepted issues | 0 | |
| Open issues | **0** | |

![SonarQube Cloud dashboard for main after PR #122](../figures/fig-07-sonarcloud-dashboard.png)

*Figure 7. SonarQube Cloud project health dashboard for `main` after PR #122 (overall code): Quality Gate passed, 0 issues, 2.6% duplication, 86.0% coverage, security rating A, 0 security issues.*

Before the fix, `main` at [`c7616ac`](https://github.com/musainanc/Healthora/commit/c7616acb0e199a5dad44892a40819d8e882ef14c) also passed the gate ([check run](https://github.com/musainanc/Healthora/runs/141295167186)), with 88.7% coverage and 0.4% duplication on new code, and reported 22 issues. They are listed in [section 4.1](#41-issues-found-at-c7616ac-and-resolved-in-pr-122). PR #122 resolved all of them, and none remains open; its own analysis reported 0 new issues, 96.2% coverage and 0.0% duplication on new code.

![SonarQube issues resolved by PR #122](../figures/fig-07b-sonarqube-issues-resolved.png)

*Figure 7b. The 22 issues reported at `c7616ac`, by rule and impact before the fix. All are resolved; 0 remain open on `main`.*

### 2.1 Duplication

The Sonar way Quality Gate limits duplication **on new code** to 3%. The new-code values stayed below the limit: 0.6% at `b3811d9`, 0.4% at `c7616ac` and at `86d77e6`, and 0.0% for PRs #121 and #122. The 3.9% shown on the dashboard at `b3811d9` was the overall-code value, which the gate does not evaluate. After PR #122 the overall-code duplication is **2.6%** (Figure 7), also below 3%.

To check where duplication remains in the current code, the production sources (`src`, `backend/src`, `tools/coverage` and `.github/workflows`, without tests) were scanned locally with jscpd 4 on 2026-11-29 with lower thresholds than SonarQube's (5 lines or 50 tokens). It found 7 clones covering 64 of 17,525 lines (**0.37%**). The largest are three 8–12 line blocks shared by `PlanRenameDialog.jsx` and `ProfileEditDialog.jsx` (focus trap and Escape handling). With SonarQube-like thresholds (10 lines and 100 tokens), jscpd found none. Extracting a shared dialog hook is recorded as a follow-up. The overall duplication on the dashboard is confirmed by the post-merge analysis.

## 3. Quality Gate history on `main`

SonarQube analyzed 119 pushes to `main` between 2026-11-22 and 2026-11-26. The gate was strict from the start, and the team worked through its conditions one at a time:

| Commit | Date | Coverage on new code | Duplication on new code | Security rating | Gate |
| --- | --- | ---: | ---: | :---: | --- |
| [`627d37d`](https://github.com/musainanc/Healthora/runs/137328728251) | 2026-11-22 | 44.2% | 4.0% | C | Failed (3 conditions) |
| `733e5a5` | 2026-11-23 | 78.0% | passed | C | Failed (2 conditions) |
| `e98c988` | 2026-11-24 | 79.6% | passed | C | Failed (2 conditions) |
| `246cb69` | 2026-11-25 | passed | passed | C | Failed (1 condition) |
| [`6cc61da`](https://github.com/musainanc/Healthora/runs/139905498995) | 2026-11-26 | passed | passed | C | Failed (1 condition) |
| [`b3811d9`](https://github.com/musainanc/Healthora/runs/140091795404) | 2026-11-26 | 87.5% | 0.6% | **A** | **Passed** |
| [`c7616ac`](https://github.com/musainanc/Healthora/runs/141295167186) | 2026-11-29 | 88.7% | 0.4% | A (0 hotspots) | **Passed**; 22 issues reported, all resolved by PR #122 |
| [`86d77e6`](https://github.com/musainanc/Healthora/runs/141326582057) | 2026-11-29 | 88.8% | 0.4% | A (0 hotspots) | **Passed, 0 issues** |

PR analyses evaluate only the code each PR changes, and the feature PRs passed their own gates (for example [#112](https://github.com/musainanc/Healthora/pull/112#issuecomment-7163433538) with zero new issues). The `main` gate also counts findings that entered the new-code period earlier, such as CI workflow files. This is why `main` stayed red while individual PRs were green. Coverage on new code rose from 44.2% to 87.5% as feature PRs added tests. Duplication fell below the 3% limit within a day. The security rating rose to A after the fixes in section 4.

## 4. Issues found and how they were handled

### 4.1 Issues found at `c7616ac` and resolved in PR #122

SonarQube Cloud reported 22 issues on `main` at `c7616ac`, before PR #122: 19 earlier issues and 3 introduced by PR #121 in `pdf-reader.js`. All 22 were checked against the SonarQube Cloud issue list, including their lines and impacts. A local scan with `eslint-plugin-sonarjs` reported the same 22 and was used to confirm the fixes before pushing.

**Severity.** No issue is a Blocker, and none has a High reliability or security impact. Three issues (#17–19) have a High **maintainability** impact. They were fixed first (section 4.3). [PR #122](https://github.com/musainanc/Healthora/pull/122) fixed all 22.

| # | File and line at `c7616ac` | Rule | Software quality impact | Resolved in PR #122 by |
| ---: | --- | --- | --- | --- |
| 1 | `backend/src/services/gemini-chat.service.js` L157 | Super-linear regular expression (author separator) | Reliability: Medium | Spaces and tabs are collapsed first, so the separator has no overlapping repetition |
| 2 | `backend/src/services/gemini-chat.service.js` L163 | Super-linear regular expression (`et al.` suffix) | Reliability: Medium | Plain `endsWith` check |
| 3 | `backend/src/services/pdf-reader.js` L120 | Super-linear regular expression (trailing punctuation) | Reliability: Medium | Character loop |
| 4 | `backend/src/services/pdf-reader.js` L211 | Super-linear regular expression (sex row) | Reliability: Medium | The optional colon and its spaces became one optional group |
| 5 | `backend/src/services/pdf-reader.js` L212 | Super-linear regular expression (birth-date row) | Reliability: Medium | Same change |
| 6 | `backend/src/services/pdf-reader.js` L252 | Super-linear regular expression (lab-table row) | Reliability: Medium | One linear scan of the row |
| 7 | `src/components/auth/Login.jsx` L20 | Super-linear regular expression (e-mail) | Reliability: Medium | Shared `isEmailFormat` in `src/services/credentialFormat.js` |
| 8 | `src/components/auth/Register.jsx` L33 | Super-linear regular expression (e-mail) | Reliability: Medium | Same helper |
| 9 | `src/components/auth/Register.jsx` L41 | Super-linear regular expression (password lookaheads) | Reliability: Medium | `hasPasswordCharacterMix`: three single-class tests |
| 10 | `backend/src/validation/profile-weights.js` L108 | Prefer `Number.NaN` over `NaN` | Reliability: Medium, Maintainability: Low | `Number.NaN` |
| 11–13 | `src/services/dashboardGoals.js` L11, L14, L19 | Prefer `Number.NaN` over `NaN` | Reliability: Medium, Maintainability: Low | `Number.NaN` |
| 14 | `src/components/PlanRenameDialog.jsx` L61 | Non-native interactive element | Reliability: Medium, Maintainability: Low | The backdrop is marked `role="presentation"`. Its click is a mouse shortcut; Escape and the close button remain the accessible way to close |
| 15 | `src/components/ProfileEditDialog.jsx` L145 | Non-native interactive element | Reliability: Medium, Maintainability: Low | Same change |
| 16 | `src/components/auth/AccountSession.jsx` L50 | Promise neither awaited nor handled | Reliability: Medium | `void loadAccount()`; the function already catches its own errors |
| 17–19 | `src/services/firebase.js` L25–27 | Exported mutable `let` binding | **Maintainability: High**, Reliability: Medium | `const` exports from an `initializeFirebase()` result (section 4.3) |
| 20 | `src/components/auth/ProfileOnboarding.jsx` L177 | Form label without accessible text | Reliability: Medium | The option name and hint are direct children of the label, where the accessible name is detected. CSS grid keeps the layout |
| 21–22 | `tests/lighthouse/welcome-smoke.mjs` L17, L19 | Assertion outside a test case | Reliability: Medium, Maintainability: Medium | The pre-collection script waits for the elements with `locator.waitFor` instead of test assertions |

**Verification.**

- The regular-expression fixes keep their results. Characterization tests pin them and pass on both the old and the new code: the citation forms in `g28-safety.test.js` and the e-mail and password cases in `credentialFormat.test.js`. A differential run of 200,000 random rows also gave identical lab-table and subject results for the old and new `pdf-reader` code.
- The new long-row test in `pdf-reader.test.js` passes in under a second on the new code. It did not finish within 300 seconds on the old patterns, which shows that the backtracking was real.
- Lint, the frontend suites (154 Vitest and 21 `node:test` tests), 228 backend unit tests, the security suite and 26 end-to-end tests passed locally after the change.
- The SonarQube Cloud analysis of PR #122 reported 0 new issues, and the post-merge analysis of `main` at `86d77e6` reports 0 open issues.


### 4.2 Security issues fixed in PR #114 (Medium severity, former security hotspots)

These six issues produced the C security rating and were the last blocking condition. They were fixed in [PR #114](https://github.com/musainanc/Healthora/pull/114).

| # | Rule | Location | Risk | Mitigation |
| --- | --- | --- | --- | --- |
| 1–3 | Omitting `--ignore-scripts` lets package lifecycle scripts run during installation | `.github/workflows/ci.yml` L29, L46; `.github/workflows/browser.yml` L23 | A compromised dependency could run arbitrary code on the CI runner during `npm ci` (supply-chain attack) | Install with `npm ci --ignore-scripts`. The skipped scripts were reviewed first: `@firebase/util` only writes config when an env variable is set, `protobufjs` only prints a warning, `fsevents` is macOS-only. All jobs stayed green |
| 4 | `npx` can install packages on demand and run their lifecycle scripts | `.github/workflows/browser.yml` L24 | A missing or typo-squatted package would be downloaded and executed | Run the lockfile-installed binary `./node_modules/.bin/playwright` |
| 5 | Define an exact package version | `.github/workflows/browser.yml` L24 | An unverified newer release could be installed | Same change. Playwright is pinned to `1.65.1` in `package.json` and the lockfile |
| 6 | Potentially hard-coded password | `src/services/authMessages.js` L6 | **False positive.** `"auth/wrong-password"` is a public Firebase error code, not a credential | The code was restructured instead of suppressing the rule: the mapping became a `Map` of `[errorCode, translationKey]` tuples. A characterization test pinning all 10 mappings and 4 fallbacks passed before and after the change |

### 4.3 Reliability and maintainability issues fixed first

| # | Rule | Location | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| 7–9 | Exporting a mutable `let` binding | `src/services/firebase.js` L25–27 (`app`, `auth`, `firebaseSetupError`) | **Maintainability: High**, Reliability: Medium. Any module could observe a reassigned binding, so the Firebase client could change after import | Firebase initialization moved into an `initializeFirebase()` function. Its result is destructured into `const` exports. A new test file ([`firebase.test.js`](../../../src/services/firebase.test.js)) covers the complete-config, missing-config and initialization-error paths. It passed before and after the refactor |
| 10–13 | Prefer `Number.NaN` over `NaN` | `src/services/dashboardGoals.js` L11, L14, L19; `backend/src/validation/profile-weights.js` L108 | Reliability: Medium, Maintainability: Low. The global `NaN` can be shadowed and is less explicit | Replaced with `Number.NaN`. The value is identical. The existing weight-parsing and measured-time validation tests cover these lines |

These seven were fixed first on the `test_work` branch, after `b3811d9`, and merged to `main` with PR #122, with lint, the frontend, backend and browser suites and the production build passing locally. They are issues #10–13 and #17–19 in [section 4.1](#41-issues-found-at-c7616ac-and-resolved-in-pr-122), which also lists the fixes for the other fifteen.

### 4.4 Earlier findings

The [first CI analysis](https://github.com/musainanc/Healthora/actions/runs/45021085533/attempts/3) in T04 reported coverage and security findings in the new coverage tooling. They were addressed before T04 was accepted. The coverage package now pins patched `glob` and `minimatch` versions through npm overrides ([GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)), and the tooling's own tests produce a separate LCOV report.

## 5. Mitigation strategy for high-severity issues

1. **Block, do not defer.** A failed Quality Gate fails the `sonarqube` check. A critical or high security, reliability or maintainability issue blocks merge and production approval ([release quality gate](../../testing/RELEASE_CHECKLIST.md)).
2. **Fix the cause in an issue-linked PR.** Each fix is scoped to the finding and reviewed like any other change.
3. **Prove behavior is unchanged.** Before refactoring flagged code, write a characterization test that passes on the old code, then keep it passing after the change (as for the Firebase initialization and the regular-expression fixes).
4. **Prefer code changes over suppression.** False positives are resolved by making the intent explicit in code. `NOSONAR` comments and rule exclusions are not used. If a finding is accepted, the rationale is recorded with an owner in SonarQube Cloud.
5. **Re-run the analysis on the fix.** A finding counts as closed only after a new analysis of the fixing commit shows it closed. The PR analysis and then the post-merge `main` analysis must pass.
6. **Cross-check with other tools.** SonarQube is the SAST source. `npm audit` covers dependency advisories, Gitleaks covers secrets, and the security test suite covers runtime authorization and input handling ([non-functional tests](../non-func-tests/NON_FUNCTIONAL_TESTS.md#3-security-testing)).

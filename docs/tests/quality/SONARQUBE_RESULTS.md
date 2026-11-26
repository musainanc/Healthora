# SonarQube analysis results and mitigation

Healthora's source code is analyzed by **SonarQube Cloud** on every pull request to `main` and every push to `main` ([T04](https://github.com/musainanc/Healthora/issues/28), [PR #87](https://github.com/musainanc/Healthora/pull/87)). This document records the results, the issues found, and how the high-severity issues were mitigated. Raw Quality Gate results copied from GitHub are in [sonarcloud-results-2026-11-26.md](sonarcloud-results-2026-11-26.md). Setup and scope are described in [SONARQUBE.md](../../testing/SONARQUBE.md).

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

**`main` at [`b3811d9`](https://github.com/musainanc/Healthora/commit/b3811d9151d0f6b0e8d2bb90b47843f6e7754e71) (2026-11-26): Quality Gate passed** ([workflow run](https://github.com/musainanc/Healthora/actions/runs/45872189306), [check run](https://github.com/musainanc/Healthora/runs/140091795404))

| Measure | Value | Gate condition |
| --- | ---: | --- |
| Security rating on new code | A | ≥ A, passed |
| Security hotspots to review | 0 | passed |
| Coverage on new code | 87.5% | ≥ 80%, passed |
| Duplication on new code | 0.6% | ≤ 3%, passed |
| Accepted issues | 0 | |
| New issues reported | 16 | Did not fail the gate. 7 were resolved in the follow-up described below and 9 remain for routine cleanup |

The PR that fixed the last failing condition, [#114](https://github.com/musainanc/Healthora/pull/114), passed with **0 new issues**, **0 security hotspots** and **100% coverage on new code**.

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

PR analyses evaluate only the code each PR changes, and the feature PRs passed their own gates (for example [#112](https://github.com/musainanc/Healthora/pull/112#issuecomment-7163433538) with zero new issues). The `main` gate also counts findings that entered the new-code period earlier, such as CI workflow files. This is why `main` stayed red while individual PRs were green. Coverage on new code rose from 44.2% to 87.5% as feature PRs added tests. Duplication fell below the 3% limit within a day. The security rating rose to A after the fixes in section 4.

## 4. Issues found and how they were handled

### 4.1 Security issues (Medium severity, former security hotspots)

These six issues produced the C security rating and were the last blocking condition. They were fixed in [PR #114](https://github.com/musainanc/Healthora/pull/114).

| # | Rule | Location | Risk | Mitigation |
| --- | --- | --- | --- | --- |
| 1–3 | Omitting `--ignore-scripts` lets package lifecycle scripts run during installation | `.github/workflows/ci.yml` L29, L46; `.github/workflows/browser.yml` L23 | A compromised dependency could run arbitrary code on the CI runner during `npm ci` (supply-chain attack) | Install with `npm ci --ignore-scripts`. The skipped scripts were reviewed first: `@firebase/util` only writes config when an env variable is set, `protobufjs` only prints a warning, `fsevents` is macOS-only. All jobs stayed green |
| 4 | `npx` can install packages on demand and run their lifecycle scripts | `.github/workflows/browser.yml` L24 | A missing or typo-squatted package would be downloaded and executed | Run the lockfile-installed binary `./node_modules/.bin/playwright` |
| 5 | Define an exact package version | `.github/workflows/browser.yml` L24 | An unverified newer release could be installed | Same change. Playwright is pinned to `1.65.1` in `package.json` and the lockfile |
| 6 | Potentially hard-coded password | `src/services/authMessages.js` L6 | **False positive.** `"auth/wrong-password"` is a public Firebase error code, not a credential | The code was restructured instead of suppressing the rule: the mapping became a `Map` of `[errorCode, translationKey]` tuples. A characterization test pinning all 10 mappings and 4 fallbacks passed before and after the change |

### 4.2 Reliability and maintainability issues

| # | Rule | Location | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| 7–9 | Exporting a mutable `let` binding | `src/services/firebase.js` L25–27 (`app`, `auth`, `firebaseSetupError`) | **Maintainability: High**, Reliability: Medium. Any module could observe a reassigned binding, so the Firebase client could change after import | Firebase initialization moved into an `initializeFirebase()` function. Its result is destructured into `const` exports. A new test file ([`firebase.test.js`](../../../src/services/firebase.test.js)) covers the complete-config, missing-config and initialization-error paths. It passed before and after the refactor |
| 10–13 | Prefer `Number.NaN` over `NaN` | `src/services/dashboardGoals.js` L11, L14, L19; `backend/src/validation/profile-weights.js` L108 | Reliability: Medium, Maintainability: Low. The global `NaN` can be shadowed and is less explicit | Replaced with `Number.NaN`. The value is identical. The existing weight-parsing and measured-time validation tests cover these lines |

All seven were resolved after `b3811d9`, with lint, the frontend, backend and browser suites and the production build passing locally. The final counts come from the post-merge CI run. The nine remaining new-code issues do not affect the Quality Gate and are handled during routine cleanup.

### 4.3 Earlier findings

The [first CI analysis](https://github.com/musainanc/Healthora/actions/runs/45021085533/attempts/3) in T04 reported coverage and security findings in the new coverage tooling. They were addressed before T04 was accepted. The coverage package now pins patched `glob` and `minimatch` versions through npm overrides ([GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4), [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)), and the tooling's own tests produce a separate LCOV report.

## 5. Mitigation strategy for high-severity issues

1. **Block, do not defer.** A failed Quality Gate fails the `sonarqube` check. A critical or high security, reliability or maintainability issue blocks merge and production approval ([release quality gate](../../testing/RELEASE_CHECKLIST.md)).
2. **Fix the cause in an issue-linked PR.** Each fix is scoped to the finding and reviewed like any other change.
3. **Prove behavior is unchanged.** Before refactoring flagged code, write a characterization test that passes on the old code, then keep it passing after the change (as in issues 6–9).
4. **Prefer code changes over suppression.** False positives are resolved by making the intent explicit in code. `NOSONAR` comments and rule exclusions are not used. If a finding is accepted, the rationale is recorded with an owner in SonarQube Cloud.
5. **Re-run the analysis on the fix.** A finding counts as closed only after a new analysis of the fixing commit shows it closed. The PR analysis and then the post-merge `main` analysis must pass.
6. **Cross-check with other tools.** SonarQube is the SAST source. `npm audit` covers dependency advisories, Gitleaks covers secrets, and the security test suite covers runtime authorization and input handling ([non-functional tests](../non-func-tests/NON_FUNCTIONAL_TESTS.md#3-security-testing)).

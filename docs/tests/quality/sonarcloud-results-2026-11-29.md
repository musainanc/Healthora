# SonarQube Cloud results — 2026-11-29

Dated copy, because the online dashboard changes after every analysis. Copied from the `SonarCloud Code Analysis` check run that SonarQube Cloud posts to GitHub. Image badges are removed. Retrieved on 2026-11-29 with `gh api repos/musainanc/Healthora/commits/c7616acb0e199a5dad44892a40819d8e882ef14c/check-runs?check_name=SonarCloud%20Code%20Analysis`.

## `c7616ac` — `main` after PR #121 (2026-11-29)

Check run: https://github.com/musainanc/Healthora/runs/141295167186

Conclusion: **success** (2026-11-29T09:17:09Z)

Quality Gate passed

Issues
 [22 New issues](https://sonarcloud.io/project/issues?id=musainanc_Healthora&branch=main&issueStatuses=OPEN,CONFIRMED&sinceLeakPeriod=true)
 [0 Accepted issues](https://sonarcloud.io/project/issues?id=musainanc_Healthora&pullRequest=main&issueStatuses=ACCEPTED)

Measures
 [0 Security Hotspots](https://sonarcloud.io/project/security_hotspots?id=musainanc_Healthora&branch=main&issueStatuses=OPEN,CONFIRMED&sinceLeakPeriod=true)
 [88.7% Coverage on New Code](https://sonarcloud.io/component_measures?id=musainanc_Healthora&branch=main&metric=new_coverage&view=list)
 [0.4% Duplication on New Code](https://sonarcloud.io/component_measures?id=musainanc_Healthora&branch=main&metric=new_duplicated_lines_density&view=list)

[See analysis details on SonarQube Cloud](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main)

## Issue list at `c7616ac` (all resolved by PR #122)

The 19 issues below were copied from the SonarQube Cloud issue list of the project on 2026-11-29. Line numbers in the list refer to the analysis in which each issue was first reported. Lines that moved in `c7616ac` are given in brackets.

| # | File | Line | Message | Impact | Clean code attribute | Tags |
| ---: | --- | ---: | --- | --- | --- | --- |
| 1 | `backend/src/services/gemini-chat.service.js` | 128 [157] | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Reliability: Medium | Intentionality | performance, regex |
| 2 | `backend/src/services/gemini-chat.service.js` | 134 [163] | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Reliability: Medium | Intentionality | performance, regex |
| 3 | `backend/src/services/pdf-reader.js` | 120 | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Reliability: Medium | Intentionality | performance, regex |
| 4 | `backend/src/validation/profile-weights.js` | 108 | Prefer `Number.NaN` over `NaN`. | Reliability: Medium, Maintainability: Low | Consistency | convention |
| 5 | `src/components/PlanRenameDialog.jsx` | 61 | Avoid non-native interactive elements. If using native HTML is not possible, add an appropriate role and support for tabbing, mouse, keyboard, and touch inputs to an interactive content element. | Reliability: Medium, Maintainability: Low | Consistency | accessibility, react |
| 6 | `src/components/ProfileEditDialog.jsx` | 145 | Same message as #5 | Reliability: Medium, Maintainability: Low | Consistency | accessibility, react |
| 7 | `src/components/auth/AccountSession.jsx` | 50 | Promises must be awaited, end with a call to .catch, end with a call to .then with a rejection handler or be explicitly marked as ignored with the 'void' operator. | Reliability: Medium | Intentionality | async |
| 8 | `src/components/auth/Login.jsx` | 20 | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Reliability: Medium | Intentionality | performance, regex |
| 9 | `src/components/auth/ProfileOnboarding.jsx` | 177 | A form label must have accessible text. | Reliability: Medium | Intentionality | accessibility, react |
| 10 | `src/components/auth/Register.jsx` | 33 | Simplify this regular expression to reduce its runtime, as it has super-linear performance due to backtracking. | Reliability: Medium | Intentionality | performance, regex |
| 11 | `src/components/auth/Register.jsx` | 41 | Same message as #10 | Reliability: Medium | Intentionality | performance, regex |
| 12–14 | `src/services/dashboardGoals.js` | 11, 14, 19 | Prefer `Number.NaN` over `NaN`. | Reliability: Medium, Maintainability: Low | Consistency | convention |
| 15–17 | `src/services/firebase.js` | 25, 26, 27 | Exporting mutable 'let' binding, use 'const' instead. | Reliability: Medium, Maintainability: High | Adaptability | — |
| 18–19 | `tests/lighthouse/welcome-smoke.mjs` | 17, 19 | Move this assertion into a test case or a lifecycle hook. | Reliability: Medium, Maintainability: Medium | Consistency | bun, chai |

The check run reports 22 issues. The remaining three are in `backend/src/services/pdf-reader.js` at lines 211, 212 and 252 of `c7616ac`, code added by PR #121, with the same message as #3 and Reliability: Medium. They were checked in the SonarQube Cloud issue list. All 22 were resolved by PR #122 ([SONARQUBE_RESULTS.md, section 4.1](SONARQUBE_RESULTS.md#41-issues-found-at-c7616ac-and-resolved-in-pr-122)). The analysis of `86d77e6` below confirms 0 open issues.

## `86d77e6` — `main` after PR #122 (2026-11-29)

Check run: https://github.com/musainanc/Healthora/runs/141326582057

Conclusion: **success**

Quality Gate passed

Issues
 0 New issues
 0 Accepted issues

Measures
 0 Security Hotspots
 88.8% Coverage on New Code
 0.4% Duplication on New Code

# Report figures

Images embedded in the [Software Testing Report](../SOFTWARE_TESTING_REPORT.md). The SonarQube Cloud project and the GitHub repository are private, so dashboard screenshots cannot be shared outside the team. Figures 1 and 7b are therefore generated from the GitHub Checks API data of the same commit. Figure 7 is a dashboard screenshot taken by a team member with access. All figures were regenerated on 2026-11-29: Figures 1–4 for `main` at `c7616ac`, Figures 7 and 7b after PR #122.

| File name | Figure | Content | Source | Report section |
| --- | --- | --- | --- | --- |
| `fig-01-github-checks.png` | Figure 1 | Every check of `main` at `c7616ac` with its result and duration | `gh api repos/musainanc/Healthora/commits/c7616ac…/check-runs`, rendered as a table with Playwright | 1. Summary |
| `fig-02-requirements-coverage.png` | Figure 2 | Requirements covered by passing tests, one bar per requirement type (FR, BR, NFR) | [`fig-02-requirements-coverage.mmd`](fig-02-requirements-coverage.mmd), rendered with Mermaid 11 | 1. Summary |
| `fig-03-ci-pipeline.png` | Figure 3 | CI pipeline diagram | [`fig-03-ci-pipeline.mmd`](fig-03-ci-pipeline.mmd), rendered with Mermaid 11 | 3.2 Continuous integration |
| `fig-04-lighthouse-scores.png` | Figure 4 | The three score gauges (100 / 100 / 100) | [`welcome-run-3.report.html`](../non-func-tests/lighthouse-c7616ac/welcome-run-3.report.html) | 6.2 Lighthouse |
| `fig-04b-lighthouse-welcome-page.png` | Figure 4b | Performance gauge and Lighthouse's final screenshot of the audited (redesigned) welcome page | Same report | 6.2 Lighthouse |
| `fig-05a-zap-frontend-before.png` | Figure 5a | "Summary of Alerts" of the frontend scan before the fix (Medium 2) | [`frontend-before-fix.html`](../non-func-tests/zap-2026-11-26/frontend-before-fix.html) | 6.4 Penetration testing |
| `fig-05b-zap-frontend-after.png` | Figure 5b | "Summary of Alerts" of the frontend scan after the fix (Medium 0) | [`frontend-after-fix.html`](../non-func-tests/zap-2026-11-26/frontend-after-fix.html) | 6.4 Penetration testing |
| `fig-07-sonarcloud-dashboard.png` | Figure 7 | SonarQube Cloud project health dashboard for `main` after PR #122 (overall code): Quality Gate passed, 0 issues, 2.6% duplication, 86.0% coverage, security rating A | Screenshot of [SonarCloud → Healthora → main](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main), taken by a team member with access | 7. SonarQube |
| `fig-07b-sonarqube-issues-resolved.png` | Figure 7b | The 22 issues reported at `c7616ac`, by rule and impact before the fix, all resolved by PR #122 (0 open) | The `SonarCloud Code Analysis` check run and the issue list in [sonarcloud-results-2026-11-29.md](../quality/sonarcloud-results-2026-11-29.md), rendered with Playwright | 7. SonarQube |

Tips for adding screenshots:

- Crop to the relevant area. Keep the browser window around 1280–1600 px wide so the text stays readable in the PDF.
- Do not capture tokens, e-mail addresses, private settings pages or real health data.
- A missing file appears as a broken image in the PDF. Remove its line from the report if you decide not to add it.

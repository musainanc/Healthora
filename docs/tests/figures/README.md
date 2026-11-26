# Report figures

Images embedded in the [Software Testing Report](../SOFTWARE_TESTING_REPORT.md). Save each image here as PNG with the exact file name below. The report already references these names, so a Markdown-to-PDF export includes them automatically.

| File name | Figure | What to capture | Source | Report section |
| --- | --- | --- | --- | --- |
| `fig-01-github-checks.png` | Figure 1 | All checks green on one commit | GitHub → PR #114 → **Checks**, or the green check list of the `b3811d9` commit on `main` | 1. Summary |
| `fig-02-requirements-coverage.png` | Figure 2 | Pie chart of the 77 covered requirements | Paste [`fig-02-requirements-coverage.mmd`](fig-02-requirements-coverage.mmd) into [mermaid.live](https://mermaid.live) → **Actions → PNG** | 1. Summary |
| `fig-03-ci-pipeline.png` | Figure 3 | CI pipeline diagram | Paste [`fig-03-ci-pipeline.mmd`](fig-03-ci-pipeline.mmd) into [mermaid.live](https://mermaid.live) → **Actions → PNG** | 3.2 Continuous integration |
| `fig-04-lighthouse-scores.png` | Figure 4 | The four score gauges at the top of the report (100 / 92 / 100) | Open [`welcome-run-2.report.html`](../non-func-tests/lighthouse-b3811d9/welcome-run-2.report.html) in a browser | 6.2 Lighthouse |
| `fig-05a-zap-frontend-before.png` | Figure 5a | "Summary of Alerts" of the frontend scan before the fix (Medium 2) | [`frontend-before-fix.html`](../non-func-tests/zap-2026-11-26/frontend-before-fix.html) | 6.4 Penetration testing |
| `fig-05b-zap-frontend-after.png` | Figure 5b | "Summary of Alerts" of the frontend scan after the fix (Medium 0) | [`frontend-after-fix.html`](../non-func-tests/zap-2026-11-26/frontend-after-fix.html) | 6.4 Penetration testing |
| `fig-07-sonarcloud-dashboard.png` | Figure 7 | `main` overview with "Quality Gate Passed" and the measures | [SonarCloud → Healthora → main](https://sonarcloud.io/dashboard?id=musainanc_Healthora&branch=main) | 7. SonarQube |

Tips:

- Crop to the relevant area. Keep the browser window around 1280–1600 px wide so the text stays readable in the PDF.
- Do not capture tokens, e-mail addresses, private settings pages or real health data.
- A missing file appears as a broken image in the PDF. Remove its line from the report if you decide not to add it.

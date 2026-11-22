# SonarQube Cloud analysis and coverage

[T04](https://github.com/musainanc/Healthora/issues/28) adds a separate [SonarQube workflow](../../.github/workflows/sonarqube.yml). The `coverage` job runs the executable frontend and backend test commands and uploads both LCOV reports, both per-file summaries, and the checked-out SHA. The `sonarqube` job imports those reports and returns SonarQube Cloud's Quality Gate result as a job result. T03's manual review decision applies to this check. Review it with the other CI results before merging.

## Connect the private repository

1. A repository administrator authorizes the SonarQube Cloud GitHub App for `musainanc/Healthora` and imports that repository into a SonarQube Cloud project. Confirm the visibility is private and copy the actual project and organization keys from **Project Information**. Under **Administration → Analysis Method**, turn off **Automatic Analysis** if enabled so GitHub Actions can run the scanner and import LCOV. [GitHub onboarding](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github) · [Automatic analysis](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/automatic-analysis)
2. Under **Settings → Secrets and variables → Actions → Variables**, add `SONAR_PROJECT_KEY` and `SONAR_ORGANIZATION` with those keys. Create a token scoped to project analysis in SonarQube Cloud and store it under **Secrets → New repository secret** as `SONAR_TOKEN`. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
3. In the SonarQube project, select the built-in **Sonar way** Quality Gate. Check its New Code conditions for coverage and for new security and reliability issues. The workflow waits for this result and fails the scan job if the gate fails. Review and report any existing security or reliability backlog separately after the first main analysis. [Quality gates](https://docs.sonarsource.com/sonarqube-cloud/standards/managing-quality-gates/introduction-to-quality-gates) · [Scanner parameters](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/analysis-parameters/parameters-not-settable-in-ui)
4. Verify a trusted `main` analysis and a same-repository PR targeting `main`. The **SonarQube → sonarqube** check should show the final Quality Gate. Record both Actions run URLs, the SonarQube analysis link, its new-code result, and the original overall findings in #28. Check that both LCOV reports were imported without unresolved source paths. [JavaScript coverage import](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/test-coverage/javascript-typescript-test-coverage)

The scan runs on `main` pushes and same-repository PRs against `main`, matching the Free plan's supported branch scope. Fork PRs and Dependabot PRs run the coverage job when repository policy permits, with the secret-dependent scan skipped. Never treat a skipped scan as a passed Quality Gate. A supported analysis event with missing settings fails with setup instructions. [SonarQube plan limits](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans)

## Local coverage verification

From a checkout of the repository root using Node.js 22.12 or later, run:

```sh
npm ci
npm ci --prefix backend
npm ci --prefix tools/coverage
npm run report --prefix tools/coverage
```

The frontend suite includes the dashboard, component, authentication, and localization tests. The backend coverage command wraps `npm --prefix backend test`, which uses T05's unit-test runner with synthetic data and loopback HTTP. T05's [isolated PostgreSQL suite](TEST_DATABASE.md) runs in the [Backend SQL integration workflow](../../.github/workflows/integration.yml). The LCOV baseline covers the 72 frontend and 18 backend tests from the default commands. PostgreSQL and browser coverage are outside this baseline.

| Local baseline at `f129cb3` with T04 changes | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| Frontend | 54.47% | 69.49% | 54.54% |
| Backend | 54.32% | 77.63% | 69.23% |

Inspect `tools/coverage/reports/frontend/coverage-summary.json` and the corresponding backend summary for per-file gaps. Examples include the frontend entry point and the backend production server and migration runner. The first live analysis and Quality Gate remain pending project and secret configuration.

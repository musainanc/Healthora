# SonarQube Cloud analysis and coverage

[T04](https://github.com/musainanc/Healthora/issues/28) adds a separate [SonarQube workflow](../../.github/workflows/sonarqube.yml). The `coverage` job installs locked dependencies with lifecycle scripts disabled. It uploads frontend and backend LCOV files and per-file summaries, the checked-out SHA, and a separate LCOV file for the report generator's integration tests. The `sonarqube` job imports the LCOV files and returns SonarQube Cloud's Quality Gate result as a job result. T03's manual review decision applies to this check. Review it with the other CI results before merging.

## Connect the private repository

1. A repository administrator authorizes the SonarQube Cloud GitHub App for `musainanc/Healthora` and imports that repository into a SonarQube Cloud project. Confirm the visibility is private and copy the actual project and organization keys from **Project Information**. Under **Administration → Analysis Method**, turn off **Automatic Analysis** if enabled so GitHub Actions can run the scanner and import LCOV. [GitHub onboarding](https://docs.sonarsource.com/sonarqube-cloud/getting-started/github) · [Automatic analysis](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/automatic-analysis)
2. Under **Settings → Secrets and variables → Actions → Variables**, add `SONAR_PROJECT_KEY` and `SONAR_ORGANIZATION` with those keys. Create a token scoped to project analysis in SonarQube Cloud and store it under **Secrets → New repository secret** as `SONAR_TOKEN`. [GitHub Actions secrets](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets)
3. In the SonarQube project, select the built-in **Sonar way** Quality Gate. Check its New Code conditions for coverage and for new security and reliability issues. The workflow waits for this result and fails the scan job if the gate fails. Review and report any existing security or reliability backlog separately after the first main analysis. [Quality gates](https://docs.sonarsource.com/sonarqube-cloud/standards/managing-quality-gates/introduction-to-quality-gates) · [Scanner parameters](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/analysis-parameters/parameters-not-settable-in-ui)
4. Verify a trusted `main` analysis and a same-repository PR targeting `main`. The **SonarQube → sonarqube** check should show the final Quality Gate. Record both Actions run URLs, the SonarQube analysis link, its new-code result, and the original overall findings in #28. Check that all three LCOV reports were imported without unresolved source paths. [JavaScript coverage import](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/test-coverage/javascript-typescript-test-coverage)

The scan runs on pushes to `main` and on [CI runs for same-repository PRs](TEST_PLAN.md#automated-checks-and-ci-triggers) targeting `main`, matching the Free plan's supported branch scope. Fork PRs and Dependabot PRs run the coverage job when repository policy permits, with the secret-dependent scan skipped. Never treat a skipped scan as a passed Quality Gate. A supported analysis event with missing settings fails with setup instructions. [SonarQube plan limits](https://docs.sonarsource.com/sonarqube-cloud/administering-sonarcloud/managing-subscription/subscription-plans)

## Local coverage verification

From a checkout of the repository root using Node.js 22.12 or later, run:

```sh
npm ci --ignore-scripts
npm ci --ignore-scripts --prefix backend
npm ci --ignore-scripts --prefix tools/coverage
npm run report --prefix tools/coverage -- "$(git rev-parse HEAD)"
```

The frontend suite includes the dashboard, component, authentication, and localization tests. The backend coverage command wraps `npm --prefix backend test`, which uses T05's unit-test runner with synthetic data and loopback HTTP. T05's [isolated PostgreSQL suite](TEST_DATABASE.md) runs in the [Backend SQL integration workflow](../../.github/workflows/integration.yml). The baseline covers 79 frontend tests, 51 backend tests, and three report generator tests. PostgreSQL and browser coverage are outside this baseline.

| Local baseline at `e43f3ce` with T04 changes | Lines | Branches | Functions |
| --- | ---: | ---: | ---: |
| Frontend | 50.21% | 68.01% | 50.00% |
| Backend | 64.83% | 82.32% | 75.22% |

Inspect `tools/coverage/reports/frontend/coverage-summary.json` and the corresponding backend summary for per-file gaps. Examples include the frontend entry point and the backend production server and migration runner. The [initial CI analysis](https://github.com/musainanc/Healthora/actions/runs/45021085533/attempts/3) loaded both application reports and identified coverage and security findings in the new tooling. They were addressed before T04 was accepted.

On `main` at `b3811d9` (2026-11-26), the Quality Gate passed with security rating A, 0 security hotspots, 87.5% coverage and 0.6% duplication on new code. Frontend line coverage is 83.84% and backend line coverage is 86.31%. See [SonarQube results](../tests/quality/SONARQUBE_RESULTS.md) and [code coverage](../tests/coverage/CODE_COVERAGE.md).

## Verify the scanner scope

The repository disables SonarScanner CLI automatic configuration for this analysis so the explicit paths in `sonar-project.properties` determine the scope. Application code in `src` and `backend/src`, coverage tooling, and GitHub workflows are in source scope. The test patterns classify the frontend tests, backend unit and integration tests, E2E suite, and `tools/coverage/report.test.mjs` as tests. Generated reports, dependencies, and image and PDF assets are outside the analysis scope. [Scanner configuration](https://docs.sonarsource.com/sonarqube-cloud/analyzing-source-code/scanners/sonarscanner-cli#automatic-configuration-scope-and-fine-tuning)

Check the scanner log for the effective test inclusions, three LCOV inputs, and the checkout SHA. Confirm that representative application and test files are classified correctly, and that generated reports and binary assets are absent from analysis. Compare the first parent of the PR's coverage artifact revision with the `main` revision used for the review. [Verifying analysis scope](https://docs.sonarsource.com/sonarqube-cloud/managing-your-projects/project-analysis/setting-analysis-scope/verifying-analysis-scope)

The coverage package pins patched `glob` and `minimatch` versions through npm overrides. Keep the overrides until c8's dependency tree can resolve patched versions directly. [glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)

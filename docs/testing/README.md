# Test procedures

This folder documents how each kind of test is set up and run. Final results and the Software Testing Report are in [`docs/tests/`](../tests/README.md).

| Document | Task | Contents |
| --- | --- | --- |
| [TEST_PLAN.md](TEST_PLAN.md) | T01, T02 | Test levels, commands, CI triggers and acceptance scenario coverage |
| [TEST_DATABASE.md](TEST_DATABASE.md) | T05 | Isolated PostgreSQL integration tests |
| [E2E.md](E2E.md) | T06 | Playwright end-to-end tests against the real stack |
| [SONARQUBE.md](SONARQUBE.md) | T04 | SonarQube Cloud setup, scope and coverage generation |
| [PERFORMANCE_BASELINE.md](PERFORMANCE_BASELINE.md) | T07 | k6 workload, thresholds and staging procedure |
| [LIGHTHOUSE_BASELINE.md](LIGHTHOUSE_BASELINE.md) | T08 | Lighthouse CI measurement |
| [SECURITY_REPORT.md](SECURITY_REPORT.md) | T09 | Dependency, secret, API security and penetration testing |
| [G31_BACKEND_VERIFICATION.md](G31_BACKEND_VERIFICATION.md) | G31 | Backend edge cases and data security verification |
| [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) | T10 | Release quality gate tied to one commit SHA |

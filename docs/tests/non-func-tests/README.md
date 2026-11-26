# Non-functional test results

Results of the performance, accessibility, security and penetration tests. The summary and interpretation are in [NON_FUNCTIONAL_TESTS.md](NON_FUNCTIONAL_TESTS.md).

| File or folder | Contents | Date |
| --- | --- | --- |
| [NON_FUNCTIONAL_TESTS.md](NON_FUNCTIONAL_TESTS.md) | Methods, results and interpretation for every non-functional test | 2026-11-26 |
| [k6-staging-2026-11-23.md](k6-staging-2026-11-23.md) | k6 load-test results on Railway staging: all four endpoints below 300 ms p95, 0% errors | 2026-11-23 |
| [lighthouse-b3811d9/](lighthouse-b3811d9/) | Lighthouse CI summary and one full HTML report from the `b3811d9` run: 100 / 92 / 100 | 2026-11-26 |
| [zap-2026-11-26/](zap-2026-11-26/README.md) | OWASP ZAP passive and authenticated active scans (before and after the fix), 18 manual attacks, finding handling | 2026-11-26 |

Security CI results (dependency audit, Gitleaks, API security tests) are linked from section 3 of NON_FUNCTIONAL_TESTS.md to the [`b3811d9` security run](https://github.com/musainanc/Healthora/actions/runs/45872189250).

# Non-functional test results

Results of the performance, accessibility, security and penetration tests. The summary and interpretation are in [NON_FUNCTIONAL_TESTS.md](NON_FUNCTIONAL_TESTS.md).

| File or folder | Contents | Date |
| --- | --- | --- |
| [NON_FUNCTIONAL_TESTS.md](NON_FUNCTIONAL_TESTS.md) | Methods, results and interpretation for every non-functional test, and the status of the staging checks | 2026-11-29 |
| [k6-staging-2026-11-29.md](k6-staging-2026-11-29.md) | k6 baseline on Railway staging at the current revision (`af1df8f`): all four endpoints below 300 ms p95, 0% errors | 2026-11-29 |
| [k6-staging-2026-11-23.md](k6-staging-2026-11-23.md) | k6 load-test results on Railway staging: all four endpoints below 300 ms p95, 0% errors | 2026-11-23 |
| [k6-local-ramp-2026-11-29.md](k6-local-ramp-2026-11-29.md) | k6 ramp (stress) test up to 50 users on the local stack, with a same-day local baseline: no latency growth, 0% errors | 2026-11-29 |
| [lighthouse-c7616ac/](lighthouse-c7616ac/) | Lighthouse CI summary and the representative HTML report from the `c7616ac` run: 100 / 100 / 100 | 2026-11-29 |
| [zap-2026-11-26/](zap-2026-11-26/README.md) | OWASP ZAP passive and authenticated active scans of the local stack (before and after the fix), 18 manual attacks, finding handling | 2026-11-26 |
| [zap-staging-2026-11-29/](zap-staging-2026-11-29/README.md) | Railway staging: CSP check with two new synthetic accounts (0 violations), ZAP passive scans before and after the HSTS fix, 17 manual attacks with raw output | 2026-11-29 |

Security CI results (dependency audit, Gitleaks, API security tests) are linked from section 3 of NON_FUNCTIONAL_TESTS.md to the [`c7616ac` security run](https://github.com/musainanc/Healthora/actions/runs/46246224939).

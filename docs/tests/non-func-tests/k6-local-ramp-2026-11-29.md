# k6 ramp (stress) test — local stack, 2026-11-29

| | |
| --- | --- |
| Tool | Grafana k6 1.5.0 (Windows build, SHA-256 checked against the release checksums), [`tests/performance/local.mjs`](../../../tests/performance/local.mjs) |
| Target | Real Express app on a loopback port with a disposable PostgreSQL 18 container (`postgres:18`), both on one Windows 11 workstation |
| Application revision | `main` at `c7616ac` plus the test_work changes of this PR (no API code changed by this PR) |
| Profiles | **Baseline:** 5 virtual users for 30 s per phase. **Ramp:** 0 → 10 → 25 → 50 virtual users over 90 s, 50 held for 30 s, then down to 0 (2 min 10 s per phase). 1 s think time per iteration in both |
| Workload per iteration | Health phase: `GET /api/v1/health`. Authenticated phase: `GET /api/v1/dashboard`, `GET /api/v1/calendar` (six Istanbul dates) and `GET /api/v1/progress` |
| Fixture | Synthetic account with a full 21-day plan, check-ins, weights, a profile and a weight-loss goal ([`fixture.sql`](../../../tests/performance/fixture.sql)), removed after the run |
| Thresholds | Same as the staging baseline: per-endpoint p95 ceilings, < 1% HTTP failures, every response check passes |
| Exit code | 0 for both profiles (all thresholds met) |

## Results

| Endpoint | Profile | Peak users | Requests | Requests/s | Median | p95 | Max | HTTP failures | Failed checks |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `GET /api/v1/health` | Baseline | 5 | 150 | 4.99 | 0.50 ms | 1.01 ms | 7.28 ms | 0% | 0 |
| `GET /api/v1/health` | Ramp | 50 | 3,545 | 27.19 | 0 ms | 0.50 ms | 4.00 ms | 0% | 0 |
| `GET /api/v1/dashboard` | Baseline | 5 | 150 | 4.93 | 8.00 ms | 9.28 ms | 18.00 ms | 0% | 0 |
| `GET /api/v1/dashboard` | Ramp | 50 | 3,513 | 26.88 | 6.01 ms | 7.01 ms | 19.02 ms | 0% | 0 |
| `GET /api/v1/calendar` | Baseline | 5 | 150 | 4.93 | 3.00 ms | 3.50 ms | 4.00 ms | 0% | 0 |
| `GET /api/v1/calendar` | Ramp | 50 | 3,513 | 26.88 | 2.00 ms | 2.50 ms | 9.01 ms | 0% | 0 |
| `GET /api/v1/progress` | Baseline | 5 | 150 | 4.93 | 2.50 ms | 3.00 ms | 3.00 ms | 0% | 0 |
| `GET /api/v1/progress` | Ramp | 50 | 3,513 | 26.88 | 2.00 ms | 2.00 ms | 3.51 ms | 0% | 0 |

The authenticated ramp phase sent 10,539 requests (80.6 requests/s) and 3,513 complete iterations, with 0 interrupted iterations. k6 on Windows reports durations in steps of about 0.5 ms, so sub-millisecond values are approximate.

## Interpretation

- **No degradation up to 50 concurrent users.** At ten times the baseline concurrency, p95 latency did not grow on any endpoint, no request failed and every response carried the expected fixture data. The database pool and the dashboard snapshot query did not become a bottleneck at this load.
- **This is not the capacity limit.** The ramp did not reach a saturation point, so it shows headroom rather than maximum throughput. With 1 s of think time, 50 users produce about 81 authenticated requests per second.
- **Local, not staging.** The run measures application and database processing on loopback. It excludes the network distance that dominates the staging p95 (77–201 ms in the [staging baseline](k6-staging-2026-11-23.md)). The ramp is restricted to local mode so a stress run cannot load shared staging without separate approval.

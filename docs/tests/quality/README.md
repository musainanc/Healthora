# Code quality (SonarQube)

| File | Contents |
| --- | --- |
| [SONARQUBE_RESULTS.md](SONARQUBE_RESULTS.md) | Analysis setup, the current Quality Gate result, the gate history on `main`, every open issue at `c7616ac` with its severity and fix, the duplication measurements and the mitigation strategy for high-severity issues |
| [sonarcloud-results-2026-11-29.md](sonarcloud-results-2026-11-29.md) | Dated copy of the SonarQube Cloud check result for `main` at `c7616ac` and the issue list |
| [sonarcloud-results-2026-11-26.md](sonarcloud-results-2026-11-26.md) | Dated copy of the Quality Gate results for four earlier analyses (first `main` analysis, last failing `main`, PR #114, first passing `main`) |

Result on `main` at `c7616ac`: **Quality Gate passed**. 0 security hotspots, 88.7% coverage and 0.4% duplication on new code, 22 open issues. None is a Blocker or has a High reliability or security impact; three have a High maintainability impact. This PR fixes all 22.

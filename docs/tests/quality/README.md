# Code quality (SonarQube)

| File | Contents |
| --- | --- |
| [SONARQUBE_RESULTS.md](SONARQUBE_RESULTS.md) | Analysis setup, the current Quality Gate result, the gate history on `main`, every issue reported at `c7616ac` with its severity and how PR #122 resolved it, the duplication measurements and the mitigation strategy for high-severity issues |
| [sonarcloud-results-2026-11-29.md](sonarcloud-results-2026-11-29.md) | Dated copies of the SonarQube Cloud check results for `main` at `c7616ac` (22 issues reported, with the issue list) and at `86d77e6` after PR #122 (0 open issues) |
| [sonarcloud-results-2026-11-26.md](sonarcloud-results-2026-11-26.md) | Dated copy of the Quality Gate results for four earlier analyses (first `main` analysis, last failing `main`, PR #114, first passing `main`) |

Result on `main` at `86d77e6`, after PR #122: **Quality Gate passed with 0 open issues**. 0 security hotspots, 88.8% coverage and 0.4% duplication on new code; 86.0% coverage and 2.6% duplication on the overall code. The 22 issues reported at `c7616ac` (none Blocker or High reliability or security; three High maintainability) are all resolved.

# Healthora changelog

This is a retrospective of selected pull requests merged into `main` before Healthora's first tagged release. The `0.x.y` milestone numbers were assigned when compiling this changelog on 2026-11-26. They identify milestones in this document only. Dates are GitHub merge dates in UTC. The commit identifiers point to the revisions integrated into `main`. GitHub listed no project tags or Releases at the time of the review.

## Unreleased

### 1.0.0 — Final handoff (2026-11-29)

- Healthora's first major version marks the end of the roadmap. All roadmap cards through G36 ([#68](https://github.com/musainanc/Healthora/issues/68)) are Done or Not planned on the [Kanban board](docs/diagrams/KANBAN.md).
- There are no application code changes since 0.10.1. The public demo stays on Railway staging at `https://healthora.up.railway.app`.
- The `v1.0.0` tag and its release notes are recorded once the release commit is approved.

### 0.10.1 — Public staging address and application fixes

- The team designated `https://healthora.up.railway.app` as the public demo URL. The application is hosted in Railway staging.
- Includes the lab-report interpretation and body-weight-based meal macros from [#121](https://github.com/musainanc/Healthora/pull/121) and the SonarQube fixes from [#122](https://github.com/musainanc/Healthora/pull/122).
- The release tag and deployed revision are pending release approval.

### 0.10.0 — Mobile navigation, repeating plans, AI quality and plan renaming (2026-11-28)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Moved phone navigation into a bottom tab bar, fixed the loading mark and favicon, described meal plans as a repeating cycle, made calorie targets proportional to maintenance energy, moved Gemini to newer models with reasoning, checked plan nutrition with the Atwater factors, focused lab replies on food advice, and added plan renaming with migration 002. | [#119](https://github.com/musainanc/Healthora/pull/119) | Recorded after merge |

### 0.9.0 — Redesigned application (2026-11-28)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Redesigned every screen around the existing palette and five dashboard tabs, moved account actions into an account menu, and added conversation renaming. | [#116](https://github.com/musainanc/Healthora/pull/116) | `c960957` |

### 0.4.1 — Release controls and security verification (2026-11-26)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Documented the release gate, including verification against the same commit SHA, Railway approval, smoke checks, and rollback. | [#113](https://github.com/musainanc/Healthora/pull/113) | `6cc61da` |
| Added defensive security checks and patched dependencies. | [#112](https://github.com/musainanc/Healthora/pull/112) | `bd005da` |

### 0.4.0 — Integrated application and AI safety (2026-11-25)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Integrated the frontend screens into one account-backed application. | [#110](https://github.com/musainanc/Healthora/pull/110) | `049112e` |
| Added per-account AI quotas, validated chat responses, and kept PDF measurements out of the displayed and stored assistant reply. | [#109](https://github.com/musainanc/Healthora/pull/109) | `cbe2462` |

### 0.3.0 — PDF attachments in chat (2026-11-24)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Added lab PDFs as chat attachments, with in-memory processing and interpretation limited to the ranges printed in the report. | [#105](https://github.com/musainanc/Healthora/pull/105) | `c3be1a2` |

### 0.2.0 — Gemini chat and the 21-day meal plan (2026-11-22 to 2026-11-23)

| Date (UTC) | Change | Pull request | Merge commit |
| --- | --- | --- | --- |
| 2026-11-23 | Added validated 21-day meal plan previews for user review. | [#91](https://github.com/musainanc/Healthora/pull/91) | `49f5ec2` |
| 2026-11-22 | Connected Gemini to account-scoped chat and resolved citations from approved nutrition sources. | [#86](https://github.com/musainanc/Healthora/pull/86) | `b608449` |
| 2026-11-22 | Added the repeating 21-day calendar and plan history. | [#89](https://github.com/musainanc/Healthora/pull/89) | `afb688e` |
| 2026-11-22 | Added explicit save and activation for 21-day meal plans. | [#88](https://github.com/musainanc/Healthora/pull/88) | `9a5cae6` |

### 0.1.0 — Account onboarding, CI, and staging (2026-11-21)

| Change | Pull request | Merge commit |
| --- | --- | --- |
| Connected Firebase sign-in to profile onboarding. | [#79](https://github.com/musainanc/Healthora/pull/79) | `7797f7a` |
| Added automated project checks in GitHub Actions. | [#78](https://github.com/musainanc/Healthora/pull/78) | `45ec225` |
| Documented the Railway staging setup and added backend liveness and database readiness smoke checks. | [#77](https://github.com/musainanc/Healthora/pull/77) | `259c869` |
| Added authenticated profile and weight history APIs. | [#75](https://github.com/musainanc/Healthora/pull/75) | `6fd0c49` |

## Proposed first tagged release — v1.0.0

Use a `vMAJOR.MINOR.PATCH` tag for the approved release commit. Use MAJOR for incompatible changes, MINOR for backward-compatible features, and PATCH for fixes. Record the tag, full commit SHA, and release notes together. The first tag and production approval are pending. [Versioning policy](.AGENTS/CONTRIBUTING.md#documentation-and-delivery) · [Release checklist](docs/testing/RELEASE_CHECKLIST.md) · [Production deployment issue](https://github.com/musainanc/Healthora/issues/66)

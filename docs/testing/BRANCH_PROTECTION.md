# Require CI checks on `main`

T03 ([#27](https://github.com/musainanc/Healthora/issues/27)) requires changes to `main` to go through a pull request with passing CI. The baseline comes from [Healthora CI](../../.github/workflows/ci.yml), delivered in [T02](https://github.com/musainanc/Healthora/pull/78).

| Required check | What runs |
| --- | --- |
| `frontend-checks` | Frontend dependency installation, lint, tests, and build |
| `backend-checks` | Backend dependency installation and tests |

Each name is defined once in the active workflow. It runs on `push` and `pull_request` without branch or path filters, uses `contents: read`, and needs no repository secrets. Require checks from the **GitHub Actions** app when GitHub offers a source selector. Before adding a check, confirm that the repository has a successful run for it within the past seven days. [GitHub required-check troubleshooting](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

## Activate the rule

The repository owner or an authorized administrator must perform these steps. Private repositories need a plan that supports branch protection. On 2026-11-22, the `EgeTimor` account had `Write` access and the rules API returned HTTP `403`, citing the current plan and repository visibility. The classic protection endpoint returned `404` for the same account. Enforcement remains unverified. [GitHub branch protection availability](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches)

1. In `musainanc/Healthora`, open **Settings → Rules → Rulesets**. Inspect existing rules that apply to `main`, then edit the applicable branch ruleset or choose **New ruleset → New branch ruleset**.
2. Name a new rule `Protect main`. Under **Target branches**, choose **Add a target → Include by pattern** and enter `main`. Set **Enforcement status** to **Active** when creating or saving the rule.
3. Enable **Require a pull request before merging** and **Require status checks to pass**. Add `frontend-checks` and `backend-checks` as separate entries. Preserve existing review requirements. Keep the bypass list empty for a new rule so the same CI requirement applies to administrators and contributors.
4. Save the rule and inspect the applied settings for `main`. Record the rule URL and the two check names in [#27](https://github.com/musainanc/Healthora/issues/27). If only classic branch protection is available, use **Settings → Branches → Add branch protection rule**, set the branch name pattern to `main`, enable both PR and status check requirements, add the same names, and select **Do not allow bypassing the above settings**. [Ruleset setup](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) · [Classic branch protection setup](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule)

If the settings are unavailable, record the plan restriction in the issue and leave enforcement pending. After activation, publish Kanban updates through the [Kanban-only PR procedure](../diagrams/GITHUB_TASK_WORKFLOW.md#publish-kanban-updates-to-main) when direct pushes are rejected.

## Verify the merge gate

GitHub Actions passed both jobs on [main at `833fbe2`](https://github.com/musainanc/Healthora/actions/runs/45002223897). T02's [intentional failure](https://github.com/musainanc/Healthora/actions/runs/44935917135) and [recovery](https://github.com/musainanc/Healthora/actions/runs/44936012782) show that CI reports both results. The following check is still required to verify that GitHub enforces those results for PRs targeting `main`.

1. After activation, create a disposable branch from the current `main`, such as `verify/t03-merge-gate`. Add `src/t03MergeGate.test.js` with an intentionally failing synthetic assertion.

   ```js
   import { expect, test } from "vitest";

   test("T03 required merge check probe", () => {
     expect(false, "Intentional T03 merge gate failure").toBe(true);
   });
   ```

2. Push the branch and open a PR targeting `main`. Leave auto-merge off. In a non-draft PR, use an account without bypass access to verify that `frontend-checks` is marked **Required**, that `npm test` fails with the probe assertion, and that GitHub reports the failed required check as a merge blocker. Record the PR, commit SHA, failing run, and merge box message.
3. Change `expect(false, ...)` to `expect(true, ...)` in the same test and push. Verify that both required checks pass and that the merge box clears the required-check blocker. If an independent rule still blocks the PR, record that condition separately. Record the second SHA and passing run. Close the verification PR without merging the probe.

## Extend the required checks

- After T04, add the exact SonarQube Quality Gate check published by the approved workflow when its successful source and fork behavior have been verified. Keep secret-dependent scans on trusted events. Never run fork code with repository secrets or a privileged token through `pull_request_target`. If the gate cannot report on supported fork PRs, define and verify the fork policy with T04 before making it required. [GitHub Actions event and secret behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) · [GitHub guidance for `pull_request_target`](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)
- After T05 and T06, add `backend-integration` and `e2e` once each check is present in `main` and consistently reports on relevant PRs. Verify a documentation-only PR as well. Workflow-level branch and path filters can leave a required check pending. [GitHub required-check troubleshooting](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)

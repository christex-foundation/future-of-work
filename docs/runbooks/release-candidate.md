<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Tag a release candidate

Do this after the latest Staging perf run on `develop` is success. Do not `git tag` a release candidate when that run is red or missing.

## Check the gate

1. Open the Actions tab and the workflow Staging perf.
2. Confirm the latest run on `develop` is success. The aggregate job is `staging-perf`.
3. If you need to prove P13, dispatch Staging perf from `develop` with `impossible_budget` set. That run must fail.
4. Download the `lighthouse-slow4g`, `lighthouse-j26`, and `playwright` artefacts from a run if you need the numbers.

Staging perf runs after Tick completes successfully on `develop`. Tick is the one mechanism that confirms the deploy. GitHub only starts `workflow_run` from the default branch (`main`). Until `.github/workflows/staging-perf.yml` is on `main`, dispatch the workflow by hand.

The measuring jobs read repository variable `STAGING_URL`. If it is unset they fail and tell the tech lead to set it. When Preview protection is on, set repository secret `VERCEL_AUTOMATION_BYPASS_SECRET`. Do not put those values in the repository.

## Tag

Only after the latest `staging-perf` run on `develop` is success:

```bash
git tag rc-<version>
git push origin rc-<version>
```

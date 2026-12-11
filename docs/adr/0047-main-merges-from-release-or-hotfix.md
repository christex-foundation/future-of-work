<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0047: Only `release/*` and `hotfix/*` merge into `main`

- Status: Accepted
- Date: 2026-12-08
- Deciders: Exit Bar H7. CTO ruling that a release PR is opened from `release/x.y`, not from `develop`.
- Relates to: spec §12, [deployment](../architecture/deployment.md)

## Context and problem statement

The hygiene `head-branch` gate allowed `develop`, `hotfix/*`, and `ops/*` into `main`. Exit bar H7 says production changes only through a release PR from `release/x.y`, or a hotfix PR. Opening the release PR from `develop` skips the candidate-tag cut.

`ops/*` was never used as a head branch. No open or closed PR has `head:ops/`. No remote `ops/*` ref exists. The closest ops-into-main change used a `cursor/*` head and an `ops:` title, before this gate existed. Keeping `ops/*` would leave a path around H7.

## Decision drivers

- H7: only `release/*` and `hotfix/*` merge into `main`
- Release PRs are cut at the candidate tag, then opened from `release/x.y`
- Do not keep an unused `ops/*` exception
- Do not loosen any other CI rule

## Considered options

1. Keep `develop` and `ops/*` in the gate
2. Allow `release/*` and `hotfix/*` only (chosen)
3. Allow `release/*` only, and fold hotfixes into `release/*`

Option 1 fails H7. Option 3 would rename a production-fix path the docs already call `hotfix/*`.

## Decision outcome

Option 2.

`scripts/ci/gates.mjs` `head-branch` allows a PR into `main` only when the head is `release/<name>` or `hotfix/<name>`. Empty prefixes (`release/`, `hotfix/`) fail. PRs into `develop` stay unconstrained.

Release flow:

1. Tag `vX.Y.Z-rc.N` on `develop`.
2. Cut `release/x.y` at that tag.
3. Open the release PR from `release/x.y` into `main`.
4. Production deploys from the `vX.Y.Z` tag.

A `hotfix/<name>` branch starts from the production tag, merges into `main`, and is merged back into `develop`.

The Conventional Commit type `ops` is unchanged. It is a title prefix, not a head-branch prefix.

### Consequences

- Good: the required `ci` check fails a `develop` → `main` PR before merge. H7 is a gate, not a convention.
- Bad: a workflow that must exist on `main` to register `workflow_dispatch` needs a `release/*` or `hotfix/*` PR, or a default-branch change outside this ADR.

### Confirmation

`tests/unit/ci/gates.test.ts` allows `release/1.0` and `hotfix/payment` into `main`, and rejects `develop`, `ops/register-workflow`, and other heads. `node scripts/ci/gates.mjs head-branch` is the same command the `hygiene` job runs.

# ADR-0029: Keep-list cleanup replaces the allowlist strip

- Status: Accepted
- Date: 2026-12-02
- Deciders: CTO (number fixed), SLDTP tech lead
- Supersedes in part: [ADR-0007](0007-delete-not-flag-allowlist-strip.md)
- Relates to: [docs/cleanup/README.md](../cleanup/README.md)

0029 is the number the CTO fixed for this decision. 0030, 0031, and 0032 are reserved for later cleanup records and are not used here.

## Context and problem statement

ADR-0007 would delete almost all of the Earn fork from an allowlist, then rebuild the product on what remained. Feature Decisions v0.4 keeps most of that fork. Thirteen features are REMOVE. The rest stay, including features a later change will reshape. An allowlist that deletes the kept product is the wrong cut. A removal is correct only when a checker passes and the kept code still builds.

## Decision drivers

- Delete only what Feature Decisions v0.4 marks REMOVE
- Each removal pull request leaves the tree building on its own
- A later edit to the remove-list must not be able to delete a path the earlier keeps protect
- Delete, don't flag stays

## Considered options

1. Proceed with the allowlist strip (ADR-0007). Rejected: it deletes code Feature Decisions v0.4 keeps.
2. Delete the thirteen REMOVE features, with a checker that proves each deletion, and keep the rest. Chosen.
3. Hide the removed features behind flags. Rejected: the same reason as ADR-0007.

## Decision outcome

Option 2. The remove-list is [`docs/cleanup/remove-list.txt`](../cleanup/remove-list.txt). The paths that must not match it are [`docs/cleanup/keep-guard.txt`](../cleanup/keep-guard.txt). [`scripts/cleanup/check-remove-list.mjs`](../../scripts/cleanup/check-remove-list.mjs) is the required CI check. A feature is enforced only when its marker file under `docs/cleanup/removed/` exists, so the removal pull requests do not edit one shared status column. How to run it is in [`docs/cleanup/README.md`](../cleanup/README.md).

Delete, don't flag stays. This record does not delete anything under `src/`, `public/`, or `prisma/`. The allowlist, the generated ledger, and `.sldtp/deleted-paths` are archived under `docs/archive/strip/`. Weekly triage still reads the archived ledger.

### Consequences

- Good: a removal fails CI if the path comes back, if kept code still imports it, or if an import does not resolve. The keep-guard carries the earlier keeps, including the per-course Q&A keep from PR #41.
- Bad: two lists to maintain. One extra marker file per feature, instead of a status column that every removal pull request would conflict on.

### Confirmation

- `node scripts/cleanup/check-remove-list.mjs` prints `OK` while no marker exists and every import resolves.
- Adding `docs/cleanup/removed/F-81.txt` while `src/pages/api/hello.ts` still exists fails with `removed path exists again`.
- A remove-list glob that matches a keep-guard path fails with `remove-list touches a guarded keep`.

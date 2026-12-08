# Keep-list cleanup

Feature Decisions v0.4 is the source of truth for what stays. The cleanup deletes only the features that record marks REMOVE. Everything else stays, including code that a later change will reshape. Delete, don't flag: a removed feature is deleted, not hidden. This record is [ADR-0029](../adr/0029-keep-list-cleanup-replaces-allowlist-strip.md). It replaces the allowlist strip in [ADR-0007](../adr/0007-delete-not-flag-allowlist-strip.md).

Nothing in `src/` is deleted by the pull request that adds this directory. Later pull requests delete, one at a time, and each one has to leave the tree building on its own.

## Order

1. This list, the checker, and the CI step. No deletions.
2. Grants (F-53).
3. Hackathons (F-34), Superteam marketing pages (F-79), and the hello route (F-81).
4. Regions and chapter membership (F-65/F-66), the activity feed (F-63), and submission likes (F-38).
5. Outside services: Sumsub (F-12), Earncognito (F-69), Airtable and Sheets (F-70), ZeroBounce (F-07), the separate X login (F-16), and the Telegram bot constants (F-59). Payment recording switches on in our own database.
6. Prisma moves from MySQL to Neon Postgres. This pull request is the engine move; it removes no feature.
7. The fresh baseline schema.

## Files

`remove-list.txt` is one glob per line: `glob | feature | pr`. A path ending in `/**` is the whole folder. `#` starts a comment.

`keep-guard.txt` is one glob per line. The checker fails if a remove-list glob matches a guarded file, and if a guarded glob matches nothing. The per-course Q&A keep from PR #41 (`src/features/comments/**`, `src/pages/api/comment/**`, `src/interface/comments.ts`) is on this list and is not on the remove-list. TipTap, the OpenRouter listing writer, and ipapi location are guarded too.

A feature is enforced when `docs/cleanup/removed/<feature-id>.txt` exists. `/` in the id is written as `_`, so F-65/F-66 uses `docs/cleanup/removed/F-65_F-66.txt`. The file is one line, the pull request title. Each removal pull request adds its own marker and does not edit this shared list, so those pull requests do not conflict here.

## Checker

From the repo root, after `pnpm install`:

```bash
node scripts/cleanup/check-remove-list.mjs
```

It scans `src/`, `scripts/`, `tests/`, `public/`, `prisma.config.ts`, `next.config.ts`, and `vitest.config.ts`. It skips `node_modules` and `src/generated/`. It fails when an enforced path exists again, a kept file imports an enforced path (including `require`, dynamic `import()`, re-exports, and `vi.mock`), any kept import does not resolve, a kept file references an enforced `public/` asset, a remove-list glob hits a guarded path, or a guarded path is missing. For a feature that is not enforced yet it prints `pending F-xx: N files, M kept files import them` and does not fail. `OK` and exit 0 means none of the failures apply.

CI runs that command in the `check` job, after typecheck.

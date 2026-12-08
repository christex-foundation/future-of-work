# ADR-0009: All product code in `src/sldtp/`, split by domain module

- Status: Accepted
- Date: 2026-11-27
- Deciders: David Ogoo (Christex), CTO, SLDTP tech lead
- Supersedes / relates to: engineering-plan ADR-005 (namespace part); CTO fork-sync-strategy §7.1; [ADR-0028](0028-data-access-layer.md); [module map](../architecture/module-map.md)

Amended 7 Dec 2026 (FND-18): the module list is accepted. `jobs` is dropped. The Earn job board stays in `src/features`. Reporting lives in `admin/reporting`. Notifications live in `platform/notifications`.

## Context and problem statement

The CTO's rule puts new code in `src/sldtp/` to avoid upstream conflicts. After the allowlist strip, that motive mostly disappears, but a clear home for product code, separate from the kept UI kit, is still useful.

## Decision drivers

- A newcomer finds any feature in one place
- No module reaches into another's tables
- No speculative layers

## Considered options

1. Keep upstream's `src/features/*` layout
2. `src/sldtp/<module>/` with a small public `index.ts` per module (chosen)
3. Hexagonal/clean-architecture layers (ports, adapters, use cases)

## Decision outcome

Option 2. Modules: `auth`, `learning`, `skills`, `hubs`, `admin`, `platform`. There is no `src/sldtp/jobs`. The Earn job board stays in `src/features` (`listings`, `listing-builder`, `sponsor-dashboard`). Reporting is `src/sldtp/admin/reporting`. Notifications are `src/sldtp/platform/notifications`.

Each module holds its own queries (through `src/lib/server/data/`), zod schemas, React components and tests. Pages (`src/pages/**`) and API routes are thin and call module functions. `platform` imports no domain module. Other modules import each other only through `index.ts`. Nothing under `src/sldtp` imports from `src/pages`. No repository/service/controller layers.

### Consequences

- Good: one obvious place for code; Semgrep rules in `semgrep-rules/` check the import rules.
- Bad: `src/pages` still has to exist (the router requires it), so each feature touches two folders.

### Confirmation

`semgrep --test semgrep-rules` and `semgrep scan --config semgrep-rules` fail a fixture that imports another module's internals, `src/pages` from `src/sldtp`, or `@/prisma` from `src/sldtp`. CI fails if a first-level `src/sldtp/*` folder lacks `README.md`.

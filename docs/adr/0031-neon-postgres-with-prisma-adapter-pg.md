# ADR-0031: Neon Postgres with @prisma/adapter-pg

- Status: Accepted
- Date: 2026-12-04
- Deciders: David Ogoo (OD-1, 2 Dec 2026), CTO
- Supersedes: [ADR-0005](0005-mariadb-prisma-migrations-only.md) and [ADR-0024](0024-cloud-first-hosting-portable-docker.md) on the engine only
- Relates to: [ADR-0028](0028-data-access-layer.md)

0031 is the number the CTO fixed for this decision. 0019, 0020, 0025, 0029, 0030, and 0032 are not used here.

## Context and problem statement

The interim database is MySQL 8.4. The spec's data model and the planned features need Postgres features such as `jsonb`, partial indexes, and `ILIKE`. Hosting is a managed Postgres service (Neon), EU region.

Nothing carries over from the interim MySQL database (FND-01). Production starts empty at the baseline release.

## Decision drivers

- One engine for the kept schema and for the PR 7 baseline
- Pooled connections for the serverless app, a direct URL for migrate
- Case-insensitive unique keys without changing stored formats beyond lower-casing
- No data migration

## Considered options

1. Stay on MySQL 8.4. Rejected. The planned model needs Postgres features.
2. PlanetScale. Rejected. The fork is leaving that host and that adapter.
3. Postgres 17 on a managed Postgres service (Neon) through `@prisma/adapter-pg`. Chosen.

## Decision outcome

Option 3.

- Prisma `provider = "postgresql"`. The app client uses `@prisma/adapter-pg` with a small pool (`max: 5`) on the pooled `DATABASE_URL`. TLS is set on that pool config, not by `sslmode` ([ADR-0025](0025-postgres-tls-verify.md)).
- Migrations and `prisma.config.ts` use the direct `DATABASE_URL_UNPOOLED`. Locally the two URLs may be the same.
- One Neon branch per environment. Previews and staging never get the production URL.
- `relationMode = "prisma"` stays in this PR. Real foreign keys and the indexes those keys need land in PR 7 (CTO, 2 Dec, spec v0.11).
- Nothing is carried over from the interim MySQL database. There is no dump loader and no import script.
- There are no Prisma migrations until PR 7. CI applies the schema from empty with `prisma migrate diff --from-empty --to-schema … --script | prisma db execute --stdin`. `prisma db push` is not used.

## Consequences

- String search uses Prisma `mode: 'insensitive'`. Unique keys (email, username, listing/sponsor/template slugs, referralCode) are lower-cased on write and lookup.
- Kept raw SQL is rewritten for Postgres: quoted mixed-case identifiers, bound parameters, `ILIKE`, `jsonb_path_exists`, `to_char` / `EXTRACT`, `ON CONFLICT`.
- `onDelete: NoAction` is invalid with `relationMode = "prisma"` on Postgres. `Comment.repliedTo` and `User.referredBy` use `Restrict` in both directions so a parent row cannot be deleted while children still point at it. Optional `SetNull` was not used: both relations keep the id when the parent stays. PR 7 re-decides every relation.
- `@db.LongText` on `Bounties.description` becomes `@db.Text`.
- CI uses `postgres:17`. The from-empty apply proves the schema is valid Postgres until the drift check returns in PR 7.
- The `migrate` Docker target still runs `prisma migrate deploy`. With an empty `prisma/migrations/` folder that is a no-op.

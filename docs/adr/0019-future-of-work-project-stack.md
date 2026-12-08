# ADR-0019: Future of Work project stack

- Status: Accepted
- Date: 2026-11-27
- Deciders: recorded from the integration head for the org tech-stack guide
- Relates to: [ADR-0004](0004-hosting-on-prem-primary-cloud-standby-cdn.md), [ADR-0005](0005-mariadb-prisma-migrations-only.md), [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md), [ADR-0014](0014-pages-router-only.md), [ADR-0017](0017-privy-saas-identity-and-data-residency.md), [architecture diagrams](../architecture/README.md)

3 Dec 2026: the integration branch is now `develop`.

Updated: cleanup PR 5 removes the separate X login. Sign-in is Privy only. See [ADR-0030](0030-payment-recording-in-our-database.md).

5 Dec 2026: `mise.toml` pins Node 24 and pnpm 10.34.9. CI installs that toolchain with `jdx/mise-action`. `.nvmrc` is removed. The package name is `future-of-work`.

7 Dec 2026: `mise.toml` defines `mise run setup` and `mise run dev`. Setup installs tools and dependencies, copies `.env.example` when `.env` is missing, applies migrations, and runs `prisma/seed.ts`.

5 Dec 2026: the required GitHub check is the aggregate job `ci`. Gitleaks and Semgrep run in `ci.yml`. There is no `security.yml`.

7 Dec 2026: Biome is the linter and formatter. `pnpm lint` runs `biome check`. CI runs `pnpm exec biome format .` without `--write`.

## Context and problem statement

The org tech-stack guide asks each project for one short ADR of the stack it actually uses. This is that record for `christex-foundation/future-of-work`, checked on `integration` at `b6c208cf6`.

## Decision outcome

| Item | What integration uses |
| --- | --- |
| Languages | TypeScript 5.8.3 (`typescript` in `package.json`). Deviation from the org guide, which prefers JSDoc: this repository follows the upstream fork, and the code is TypeScript. |
| Node | Node 24. `mise.toml` pins `node = "24"`. `package.json` `engines` is `>=24 <25`. CI installs tools through `jdx/mise-action`. The image is `node:24-bookworm-slim` ([ADR-0024](0024-cloud-first-hosting-portable-docker.md)). There is no `.nvmrc`. |
| Package manager | pnpm 10.34.9, pinned in `mise.toml` and in `package.json` `packageManager`. Install is `pnpm install --frozen-lockfile`. `mise run setup` uses that command. `vercel.json` uses the same install command. `pnpm.minimumReleaseAge` is 1440 minutes. `pnpm.onlyBuiltDependencies` allowlists packages that may run install scripts. |
| Package name | `future-of-work`. |
| Web | Next.js 16.4.6 (`next`, exact) and React 19.2.4. UI pages are the Pages Router: 91 files under `src/pages`, excluding `src/pages/api`. [ADR-0014](0014-pages-router-only.md) accepts Pages Router for pages and API routes. The head still has 70 App Router handlers under `src/app/api`, plus `src/app/robots.txt/route.ts`, `src/app/.well-known/agent.json/route.ts` and `src/app/sitemap.ts`. There are no App Router pages. The strip deletes `src/app`. |
| Backend | Next.js API routes in this one process. There is no separate service. A new standalone service would default to Hono, and that choice needs its own ADR before the service is added. |
| Lint, format, typecheck | `pnpm lint` runs `biome check .`, then `scripts/check-pages-tests.mjs` and `scripts/ci/check-sldtp-readmes.mjs`. `pnpm format` runs `biome check --write .`. CI also runs `pnpm exec biome format .` (Biome 2.6 dropped `--check`; format without `--write` is the check). Biome `useImportType` is an error (`separatedType`). `pnpm check-types` runs `tsc --noEmit --pretty`. `tsconfig.json` sets `strict`, `noImplicitOverride`, and `verbatimModuleSyntax`. `scripts/ci/check-ts-ratchet.mjs` fails if `any`, `@ts-expect-error`, or `exactOptionalPropertyTypes` errors rise ([ADR-0044](0044-typescript-strict-ratchet.md)). The required GitHub check is the aggregate job `ci` in `.github/workflows/ci.yml`. It needs lint, format, typecheck, the TypeScript ratchet, `pnpm test`, `pnpm test:db`, audit, the image build, Gitleaks, Semgrep, `ruleset`, `policy`, `csp`, `bundle`, and PR hygiene. |
| Database | MySQL 8.4 LTS. Prisma 7.4.2 (`prisma` exact; `@prisma/client` is `^7.4.2`). `prisma/schema.prisma` sets `provider = "mysql"` and `relationMode = "prisma"`. The baseline is `prisma/migrations/0_init`. `src/prisma.ts` uses `@prisma/adapter-mariadb` for the MySQL protocol, and the PlanetScale adapter when the URL is PlanetScale. [ADR-0005](0005-mariadb-prisma-migrations-only.md). |
| Auth | Privy is the login: `@privy-io/react-auth` in `src/components/providers.tsx`, server checks through `src/features/auth/utils/getPrivyToken.ts`. `loginMethods` is `['email']`. [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md). `next-auth` 4.24.15 is not the login. Its only provider is Twitter, in `src/pages/api/auth/[...nextauth].ts`, which links an X account onto the Privy user. `SessionProvider` is mounted from `src/pages/_app.tsx`. [ADR-0017](0017-privy-saas-identity-and-data-residency.md) records the SaaS residency risk. |
| Hosting | Vercel region `fra1` now. The portable image is Next.js standalone on Node 24. [ADR-0024](0024-cloud-first-hosting-portable-docker.md) supersedes [ADR-0004](0004-hosting-on-prem-primary-cloud-standby-cdn.md). See [deployment](../architecture/deployment.md). |
| Tests | `pnpm test` runs `vitest run`. `src/lib/env.test.ts` covers the boot env helper ([ADR-0021](0021-app-env-helper.md)). There is no Playwright suite on this branch. |

### Consequences

- Good: one page that matches the tree, with planned rows owned by the ADR that decided them.
- Bad: JSDoc, a test runner, and a second service on Hono are org defaults this fork does not use. The runtime this fork moves to now, Node 24, is Maintenance LTS. Active LTS is Node 26, which waits until dependencies support it.

### Confirmation

A pull request that changes this stack updates this ADR and the diagrams in `docs/architecture/` in the same pull request.

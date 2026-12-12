<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Agents

Follow this file. `CLAUDE.md` and `.cursor/rules` point here and do not copy it.
Project docs: [docs/README.md](docs/README.md).
Handbook: [Christex Engineering Practices](https://docs.google.com/document/d/1UGa4l9p3iMKJd0YEMwpybCENoEewwkq1Cp_tnwlZPco/edit).
Secure coding: [docs/security/secure-coding.md](docs/security/secure-coding.md).

## Setup

Node 24 and pnpm 10.34.9 come from `mise.toml`.

```bash
mise run setup
mise run dev
```

`mise run setup` installs tools and dependencies, creates `.env` from `.env.example` when `.env` is missing, applies migrations, and runs the synthetic seed. It does not overwrite an existing `.env`. Set `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in `.env`. Names only: `.env.example`. The task sets `SEED_ALLOW=staging`. The host guard still applies. See [docs/dev-staging-data.md](docs/dev-staging-data.md).

## Test and lint

```bash
pnpm lint
pnpm check-types
node scripts/ci/check-ts-ratchet.mjs
pnpm test
pnpm test:db
```

`pnpm lint` is `biome check`, the pages-test guard, the `src/sldtp/*/README.md` check, and the one-`[AC:]`-tag-per-test check. Formatting is `pnpm exec biome format .` without `--write`. The TypeScript ratchet is [ADR-0044](docs/adr/0044-typescript-strict-ratchet.md).

## Module map

New product code lives in `src/sldtp/` ([ADR-0009](docs/adr/0009-src-sldtp-module-boundary.md)). Pages and API routes stay thin.

| Module | Owns |
| --- | --- |
| `auth` | Privy session to `User` and role |
| `learning` | courses, quizzes, sync, certificates |
| `skills` | taxonomy and user skills |
| `hubs` | roster, CSV import, attendance |
| `admin` | admin UI; reporting in `admin/reporting` |
| `platform` | env, mail, audit, i18n, media; notifications in `platform/notifications` |

The Earn job board stays in `src/features` (`listings`, `listing-builder`, `sponsor-dashboard`). There is no `src/sldtp/jobs`.

Import another module only through its `index.ts`. Import none of `src/pages` from `src/sldtp`. Diagram: [docs/architecture/module-map.md](docs/architecture/module-map.md).

## Five rules

1. **Data access.** Reads and writes go through `src/lib/server/data/` ([ADR-0028](docs/adr/0028-data-access-layer.md)). Do not import `@/prisma` from `src/sldtp` or from a route you add.
2. **Validated inputs.** Parse body, query, and params with zod at the handler. Return `{ error: { code, message } }`.
3. **No secrets.** Never put secrets or personal data in code, tests, logs, URLs, or PR text.
4. **Logging.** `import logger from '@/lib/server/log'`. Do not `console.log` on the server. Do not log email, phone, NIN, gender, disability, date of birth, or address.
5. **Bundle size.** Do not add Privy, Solana, gsap, motion, tiptap, or PostHog to first paint. Flagged-off code must not land in other routes. Do not preload fonts a route does not paint above the fold. Daybreak home is Fraunces + Hanken Grotesk only (woff2, `font-display: swap`).

## Release

`develop` is the next release. Production is `main`.

1. Tag `vX.Y.Z-rc.N` on `develop`.
2. Cut `release/x.y` at that tag.
3. Open the release PR from `release/x.y` into `main`. The hygiene gate rejects any other head, including `develop`. `hotfix/<name>` is the exception for a production fix.

See [spec §12](docs/spec.md) and [deployment](docs/architecture/deployment.md).

## Pull requests

Open against `develop`. Title is a Conventional Commit. Body starts with `Part of #N`. Do not use `Closes`, `Fixes`, or `Resolves`.

After you open a non-draft pull request, run:

```bash
gh pr merge --auto --squash
```

Adding a required label re-runs `gates`. Only an allowlisted account's most recent `labeled` event counts, and it is tied to the gated patch at that head. After a gated change, that account removes the label and adds it again at the current head. Do not apply `security-cleared`, `qa-approved`, `cto-approved`, or `deps-approved` yourself. After merge, David: (a) add the required check named exactly `gates / evaluate` on `protect-main-develop` and on `release/*`; (b) turn `allow_auto_merge` on. There is no merging bot. Path to label mapping and actors: `.github/gates.yml`.

## Never do

- Import another `src/sldtp` module through a nested path.
- Import `src/pages` from `src/sldtp`.
- Import Prisma outside `src/lib/server/data/` and `src/prisma.ts`.
- Add a direct npm dependency without the `deps-approved` label, or change `.github/workflows/**` or licence files without `cto-approved`.
- Couple new code to Sentry, Upstash, Privy, Resend, Cloudinary, or PostHog outside the modules that already own them.
- Turn on `FEATURE_LEARN`, `FEATURE_JOBS_V2`, or `FEATURE_REPORTING` in production. `src/lib/flags.ts` reports them off there.
- Put hours, staffing, cost, or private hostnames in this public repo.
- Copy this file into `CLAUDE.md` or `.cursor/rules`.

## Flags

`src/lib/flags.ts` reads `FEATURE_LEARN`, `FEATURE_JOBS_V2`, and `FEATURE_REPORTING`. Unset is off. Production is always off.

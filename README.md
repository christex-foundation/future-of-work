# Future of Work

This repository is a public fork of [SuperteamDAO/earn](https://github.com/SuperteamDAO/earn). Christex Foundation maintains it as the SLDTP platform. The licence is GNU AGPL version 3. The terms are the verbatim [`LICENSE`](LICENSE) file. Fork notes live in [fork and upstream sync](docs/fork-and-upstream-sync.md).

## What the project is

Future of Work is the Sierra Leone Digital Talent Platform (SLDTP). It is a learning, jobs, and reporting product on this Earn fork. New product code lives in `src/sldtp/`. The Earn job board stays in `src/features`. Project docs start at [docs/README.md](docs/README.md).

## Prerequisites

Install [mise](https://mise.jdx.dev/). `mise.toml` pins Node 24 and pnpm 10.34.9. You also need Postgres 17. A Neon branch is the default. Local Postgres 17 is fine.

## Setup

Put `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in `.env`. Use the names in [`.env.example`](.env.example). `mise run setup` copies `.env.example` to `.env` only when `.env` is missing. It does not overwrite an existing `.env`.

The seed needs the host guard in [Load synthetic QA data](docs/dev-staging-data.md). When `PRODUCTION_DATABASE_URL` is unset, set `STAGING_NEON_ENDPOINT` to the host of `DATABASE_URL`.

```bash
mise run setup
```

That command installs the tools in `mise.toml` and runs `pnpm install --frozen-lockfile`. It applies Prisma migrations to your Postgres 17 database. It then runs `prisma/seed.ts` with `SEED_ALLOW=staging`. The seed is synthetic and idempotent. It refuses to run when `APP_ENV`, `NODE_ENV`, or `VERCEL_ENV` is production.

## Environment variables needed

Names only. Values stay in your `.env`. The full list of names is [`.env.example`](.env.example).

Needed to migrate, seed, and run:

- `DATABASE_URL`
- `DATABASE_URL_UNPOOLED`
- `APP_ENV`
- `NEXT_PUBLIC_SITE_URL`

Needed for the seed host guard when `PRODUCTION_DATABASE_URL` is unset:

- `STAGING_NEON_ENDPOINT`

`mise run setup` sets `SEED_ALLOW=staging` for the seed step. Do not set `SEED_ALLOW` in a production environment.

Sign-in, media, and wallet features need the Privy, Cloudinary, and RPC names in `.env.example`. Do not set `RESEND_API_KEY` outside production. Outside production the app logs the template name and does not send.

## How to run

```bash
mise run dev
```

That command runs `pnpm dev`. `pnpm dev` starts `next dev`. Open the origin in `NEXT_PUBLIC_SITE_URL`. `GET /healthz` returns 200 when the database answers.

## How to test

```bash
pnpm lint
pnpm check-types
node scripts/ci/check-ts-ratchet.mjs
pnpm test
pnpm test:db
```

`pnpm test:db` needs Postgres 17. After seed, scan with `node scripts/staging-checks.mjs scan`. You should see `pass synthetic-scan`. See [Load synthetic QA data](docs/dev-staging-data.md).

## How to deploy

The app deploys on Vercel. The database is Postgres 17. See [Deployment](docs/architecture/deployment.md). Do not tag a release candidate until the latest [staging-perf](docs/runbooks/release-candidate.md) run on develop is success.

`APP_ENV` and `NEXT_PUBLIC_SITE_URL` are read at build time. Build once per environment. Do not promote a build across environments. GitHub Actions in `.github/workflows/ci.yml` is the required check. The aggregate job is `ci`. It needs `changes`, `hygiene`, `check`, `audit`, `image`, `gitleaks`, `semgrep`, `ruleset`, `policy`, and `bundle`.


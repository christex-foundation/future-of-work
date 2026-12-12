# ADR-0024: Cloud-first hosting, portable to a self-hosted data centre

- Status: Accepted. Engine superseded by [ADR-0031](0031-neon-postgres-with-prisma-adapter-pg.md).
- Date: 2026-12-01
- Deciders: CTO
- Supersedes: [ADR-0004](0004-hosting-on-prem-primary-cloud-standby-cdn.md)

## Amendment (2026-12-07)

`vercel.json` sets the function region to `fra1`. Cache classes are immutable static assets, a short shared cache for public HTML, `private, no-store` for personal HTML and for every `/api/*` response by default, and `no-store` for `/healthz`. Personal responses require `private` and `no-store` together. Bare `no-store` is not enough. `scripts/check-cache-headers.mjs` credits `withAuth`, `withSponsorAuth`, and `withAgentAuth` only in call form. That check fails when `docs/architecture/route-inventory.json` is missing or is not JSON. [ADR-0045](0045-api-cache-private-no-store.md) sets `/api/:path*` to `private, no-store`. Only `PUBLIC_API_CACHE_PREFIXES` may send `public` or `s-maxage`. `/earn/new` is personal because `getServerSideProps` in `src/pages/earn/new/index.tsx` forwards the request cookie to `/api/user`. `/earn/t/[slug]` and `/earn/t/[slug]/pro` are personal because they include the user's newest proof of work.

## Context and problem statement

The app runs on Vercel now. A later move to a self-hosted data centre has to use the same build, the same database engine, and a reverse proxy. ADR-0004 put the primary site on-prem, rejected Docker, and set recovery at a 24-hour RPO and an 8-hour RTO from nightly dumps.

## Decision drivers

- Ship on Vercel without a second codebase
- Keep one MySQL line for the cloud and the data centre
- Make a later move a deploy change, not a rewrite
- Leave Redis optional

## Considered options

1. Stay on the ADR-0004 plan and add Docker later
2. Vercel now, Next.js standalone in a Docker image, MySQL 8.4 in both places (chosen)
3. Move the database to Postgres

## Decision outcome

Option 2.

- **Now.** Vercel, region `fra1`. MySQL 8.4 stays in Western Europe. The database vendor is not chosen in this record. The app does not use Postgres.
- **Headers.** [ADR-0023](0023-baseline-security-headers.md) stays. `headers()` sends `baselineSecurityHeaders` on Vercel and from the standalone server.
- **Image.** `next.config.ts` sets `output: 'standalone'`. Vercel ignores that option. The `Dockerfile` target `app` is `node:24-bookworm-slim`, multi-stage, pnpm via corepack, `prisma generate` during the build, non-root `node`, and `node server.js` on `PORT` (default 3000) with `HOSTNAME=0.0.0.0`. The run stage copies `.next/standalone`, `.next/static`, and `public`. No secrets are baked in. `NEXT_PUBLIC_*` values are inlined at `next build`, so each environment gets its own image. That matches [ADR-0021](0021-app-env-helper.md). Run the container with a read-only root filesystem and tmpfs on `/tmp` and `/app/.next/cache`. Set `NODE_OPTIONS=--max-old-space-size=1536`. On the host, publish `127.0.0.1:3000` so only the reverse proxy reaches it.
- **Migrations.** The `migrate` target runs `prisma migrate deploy` and exits. The app container does not migrate. `prisma/migrations/0_init` is the baseline for the current schema. An existing database, including production, is marked with `prisma migrate resolve --applied 0_init`. Do not run `0_init` against a database that already has the tables. After that, schema changes go through `prisma migrate deploy` only. `prisma db push` is limited to the empty CI database that the tests use.
- **Database.** MySQL 8.4 LTS, through Prisma. Not MariaDB. Not Postgres. `prisma/schema.prisma` stays `provider = "mysql"`. `src/prisma.ts` still uses `@prisma/adapter-mariadb`, which speaks the MySQL protocol. TLS with `caching_sha2_password` is not tested here.
- **Recovery.** Failover from the data centre back to the cloud standby has an RPO of 15 minutes and an RTO of 2 hours. These replace the ADR-0004 targets.
- **Redis.** Optional in development, test, and preview, per [ADR-0022](0022-redis-optional-in-memory-fallback.md). Staging and production require both Upstash variables. With neither variable set on the optional slots, run one app container. The in-memory fallback is that process only. At the data centre, Redis 7 stays on the Docker network and `serverless-redis-http` fronts it. `@upstash/redis` and `@upstash/ratelimit` (`fixedWindow`, `analytics: true`) speak HTTPS to that proxy. No application change. A probe against Redis 7.4 and `hiett/serverless-redis-http` set, got, deleted, `EVAL`'d, and limited 2 requests per 30 seconds, including with analytics on.
- **Client address.** Off Vercel, set `TRUSTED_PROXY_IPS` to the reverse proxy, as amended in [ADR-0022](0022-redis-optional-in-memory-fallback.md). Do not publish the app port on a Docker network. JSON request logs are later.

### Consequences

- Good: one Next build runs on Vercel now and in a container later. Migrations are a separate command with a separate image.
- Bad: a build cannot be promoted across environments, because `APP_ENV` and `NEXT_PUBLIC_SITE_URL` are fixed at build time. Off Vercel, a missing `TRUSTED_PROXY_IPS` makes every caller behind one proxy share one rate-limit key.

### Confirmation

`docker build` produces the `app` target and the `migrate` target. The app container serves `GET /healthz`. CI builds both targets with `push: false`. CI applies `0_init` to an empty MySQL 8.4 and checks migration drift.

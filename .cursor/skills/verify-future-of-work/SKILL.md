---
name: verify-future-of-work
description: Launch the Future of Work Next.js app and drive its web UI in a browser to prove a change. Use when a local run, a real user path, and saved evidence are needed.
---
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Verify Future of Work

The primary thing a person uses is the web UI. Pages live under `src/pages` on the Pages Router. API routes live under `src/pages/api` and `src/app/api` in the same Next.js process. This skill drives the web UI with Playwright. It does not add a test endpoint or an auth bypass.

`launch.sh` is the only setup path. Do not run `mise run setup` from the README for this skill. Stop if the database host is not `127.0.0.1` or `localhost`.

Create `.env` from `.env.example` with Postgres 17 on loopback. Use the root [README](../../../README.md) only to install mise and Postgres. `launch.sh` then applies Prisma 7 migrations and `prisma/seed.ts`. See [Load synthetic QA data](../../../docs/dev-staging-data.md) for the seed host guard. `launch.sh` does not copy `STAGING_NEON_ENDPOINT` from the URL. It pins that marker to the allowlisted loopback name after the host check.

Read [features/README.md](features/README.md) before a drive. Use the feature file for the path you are proving.

## Launch

From the repo root, after `.env` exists and names a Postgres 17 database on `127.0.0.1` or `localhost`. Stop if the host is anything else.

```bash
bash .cursor/skills/verify-future-of-work/scripts/launch.sh
```

What the script does, in order:

1. It reads names from the repo `.env`. It does not write `.env`. It writes `.cursor/skills/verify-future-of-work/.run/env` for doctor and drive.
2. It refuses a non-Postgres `DATABASE_URL`.
3. It refuses unless every host on `DATABASE_URL` is exactly `127.0.0.1` or `localhost`. If `DATABASE_URL_UNPOOLED` or `SHADOW_DATABASE_URL` is set, it applies the same check. It fails before `mise run setup`. It then sets `DATABASE_URL_UNPOOLED` to the checked `DATABASE_URL` and unsets `SHADOW_DATABASE_URL`.
4. After the host check it unsets `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `REDIS_URL`, and `AGENT_REDIS_URL`.
5. It does not inherit `NEXT_PUBLIC_RPC_URL` or `NEXT_PUBLIC_RPC_WS_URL` from `.env`. Empty values become `example.invalid` and `wss://example.invalid`. The only other allowed values are `api.devnet.solana.com` and `wss://api.devnet.solana.com` from [CONTRIBUTING.md](../../../CONTRIBUTING.md). Any other RPC fails before setup.
6. It runs `mise run setup` unless `VERIFY_SKIP_SETUP=1`. That is migrate plus the synthetic `qa-` seed.
7. It starts `pnpm dev -H 127.0.0.1 -p 3000` in its own process group. Override the port with `VERIFY_PORT`.

`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` stay unset. Cache and rate limits use the in-memory fallback. `REDIS_URL` and `AGENT_REDIS_URL` stay unset. Mail is captured inline outside production.

If `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, and `PRIVY_TEST_VERIFICATION_KEY` are already in the environment, launch copies them onto `NEXT_PUBLIC_PRIVY_APP_ID`, `PRIVY_APP_SECRET`, and `PRIVY_VERIFICATION_KEY`. When those are empty, launch sets verification placeholders so `PrivyProvider` can render public pages. Those values are not a Privy application. `.run/env` sets `VERIFY_PRIVY_PLACEHOLDER=1`. Restart the dev server after you replace them. `NEXT_PUBLIC_*` values are read when `pnpm dev` starts.

Ready means all of these are true:

- `GET /healthz` returns 200.
- `GET /earn/all` returns a body that contains `own cover`.
- `GET /api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc` returns JSON that contains the exact slug `"qa-open-bounty"`. A body that only contains `qa-open-bounty-beta` is not ready.

A port that accepts TCP is not ready. The script prints `ready http://127.0.0.1:3000/earn/all` only after those checks pass. If they do not pass, it prints the server log, runs cleanup, and exits non-zero.

Two instances at once need a second checkout. Both would share `.next` in one checkout. Give the second checkout its own `VERIFY_PORT` and its own database in `.env`. Launch exits if the chosen port is already taken by a process this run did not start. Do not kill that process from this skill.

Teardown is [cleanup.sh](scripts/cleanup.sh).

## Doctor

Run this before the first drive, and again after a drive that did something you did not expect.

```bash
bash .cursor/skills/verify-future-of-work/scripts/doctor.sh
```

The script is read-only. It prints one fact per line:

- `process=up` and the pid from `.run/pid`
- `build=` the git SHA recorded at launch. It fails when that SHA is not `HEAD`.
- `dirty=yes` or `dirty=no` from `git status --porcelain`. A dirty tree does not fail the check. `pnpm dev` is serving the working tree.
- `port=` the listener on `VERIFY_PORT`. The listener must be the launched pid or a child of it.
- `healthz=ok` from `GET /healthz`
- `database=up` with Postgres `version()` starting `PostgreSQL 17`, plus a row for slug `qa-open-bounty`
- `auth=valid` when `VERIFY_PRIVY_PLACEHOLDER` is not `1`, `NEXT_PUBLIC_PRIVY_APP_ID` is 25 characters, `PRIVY_APP_SECRET` is non-empty, and `PRIVY_VERIFICATION_KEY` contains the PEM begin and end lines. `auth=blocked reason=placeholder` when launch filled the placeholders. Otherwise `auth=blocked` and the missing names. This checks shape. It does not call Privy.

`auth=blocked` does not fail the script. Public pages do not send a Privy token. Stop if you are about to drive sign-in, a submission, or the sponsor dashboard and the line says `auth=blocked`.

Exit 0 means the process, build, port, healthz, and database checks passed.

## Drive

`@playwright/test` is not a dependency. Install Chromium with pnpm:

```bash
pnpm dlx playwright@1.65.1 install chromium
```

`drive-browse.sh` runs that install when `import 'playwright'` fails, then loads `playwright/index.mjs` from the dlx directory. After the dependency is in the repo, the same script uses `pnpm exec playwright install chromium` and `import 'playwright'`.

Prefer `getByRole` with the accessible name. This repo has no `data-testid` attributes. Do not click by coordinates.

The mapped public drive is:

```bash
bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh
```

That script opens `/earn/all`, waits for the heading that contains `own cover`, waits for `a[href="/earn/listing/qa-open-bounty"]`, checks that `QA bounty with winners announced` is absent, clicks the button named `Development`, opens the listing, and checks the level-1 heading `QA open bounty`. Do not wait on the accessible name `QA open bounty`. That name also matches `QA open bounty beta`. Selectors for the other features are in `features/`.

Sign-in, when a Privy test app exists, starts at `/earn/signin`. The button is `Continue with Email`. There is no bypass. If `auth=blocked`, do not type a guessed code. Record the missing names and stop that feature.

A proof drives the path in the feature file. Do not call an internal setter, and do not add a route that exists only for the check.

## Evidence

Write proof under `.cursor/skills/verify-future-of-work/evidence/<feature-id>/<timestamp>/`. That directory is gitignored. Cleanup does not delete it.

`drive-browse.sh` writes:

- `board.png` and `board.aria.txt` after the board shows `QA open bounty`
- `listing.png` and `listing.aria.txt` after the listing heading is visible
- `listings.json`, the body of `GET /api/listings?context=all&tab=all&category=Development&status=open&sortBy=Date&order=asc`
- `bounty-row.json`, the Prisma row for slug `qa-open-bounty`
- `report.txt`, the action lines and the resulting URL, API status, and database columns

Copy doctor stdout to `doctor.txt` in the same directory when you want the health check next to the proof.

For a path that writes, save the screen after the action and a second read of the row that changed. `prisma/seed.ts` inserts an `Approved` winner on `qa-winners-bounty`. It does not insert a `Pending` submission or a `CreditLedger` row. Do not change a journey so a missing credit is no longer required.

Mock only at a boundary the app already has. Privy, ZeroBounce, Resend, Cloudinary, and Solana RPC are external. This skill does not stub them inside the app.

## Cleanup

```bash
bash .cursor/skills/verify-future-of-work/scripts/cleanup.sh
```

The script reads `.run/pid` and signals that process group. It does not use `killall` or `pkill`. It does not stop Postgres. It does not drop the database. It does not delete `evidence/`. It removes the pid file and `.run/env`.

Run cleanup after a failed launch too, so a half-started server does not keep the port. Launch already does that when the ready check fails.

## Helpers

From the repo root:

```bash
bash .cursor/skills/verify-future-of-work/scripts/launch.sh
bash .cursor/skills/verify-future-of-work/scripts/doctor.sh
bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh
bash .cursor/skills/verify-future-of-work/scripts/cleanup.sh
```

`scripts/db.mjs` is a read-only Prisma check of the seeded row. Source `.run/env` first.

```bash
set -a
source .cursor/skills/verify-future-of-work/.run/env
set +a
node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .cursor/skills/verify-future-of-work/scripts/db.mjs status
node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .cursor/skills/verify-future-of-work/scripts/db.mjs row qa-open-bounty
```

Keep this skill current with `maintain-verification-skill` when routes or selectors change.

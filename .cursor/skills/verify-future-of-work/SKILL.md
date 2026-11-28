---
name: verify-future-of-work
description: Launch the Future of Work Next.js app and drive its web UI in a browser to prove a change. Use when a local run, a real user path, and saved evidence are needed.
---

# Verify Future of Work

The primary thing a person uses is the web UI. Pages live under `src/pages` on the Pages Router. API routes live under `src/pages/api` and `src/app/api` in the same Next.js process. This skill drives the web UI with Playwright. It does not add a test endpoint or an auth bypass.

Playwright journeys 1 to 4 are on the unmerged pull request [christex-foundation/future-of-work#8](https://github.com/christex-foundation/future-of-work/pull/8), in `tests/e2e/`. Do not edit `tests/e2e/` or `e2e/`. This skill repeats the same schema step and the same public selectors. It does not import that suite, because this branch does not contain it.

Read [features/README.md](features/README.md) before a drive. Use the feature file for the path you are proving.

## Launch

Preconditions:

- Node 24 is on `PATH`. `package.json` `engines` is `>=24 <25`.
- pnpm 10.34.9 is on `PATH`. The repo pins `packageManager`.
- MariaDB 10.11 is listening on `127.0.0.1:3306`.
- Redis is listening. The default URL is `redis://127.0.0.1:6379`.
- `DATABASE_URL` points at an existing empty database. The default is `mysql://fow:fow@127.0.0.1:3306/fow_verify`. The account must be allowed to create tables. The script does not create the database.
- Create that database once:

```sql
CREATE DATABASE fow_verify CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'fow'@'127.0.0.1' IDENTIFIED BY 'fow';
GRANT ALL PRIVILEGES ON fow_verify.* TO 'fow'@'127.0.0.1';
FLUSH PRIVILEGES;
```

From the repo root:

```bash
bash .cursor/skills/verify-future-of-work/scripts/launch.sh
```

What the script does, in order:

1. It writes `.cursor/skills/verify-future-of-work/.run/env` and does not write a repo `.env`.
2. It checks Redis with `redis-cli ping`.
3. It installs `mysql2` into the skill directory if that package is missing.
4. It runs `pnpm install --frozen-lockfile` in the repo if `node_modules/next` is missing. `HUSKY=0` is set.
5. It applies the schema when `User` does not exist. `prisma/migrations` is gitignored and is absent on this branch, so the command is `pnpm exec prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` piped to `pnpm exec prisma db execute --stdin`. When a migration directory with a migration folder exists, it runs `pnpm exec prisma migrate deploy` instead. It does not run `db push`.
6. It runs `node --import .cursor/skills/verify-future-of-work/scripts/register-mysql2.mjs scripts/seed-listings.mjs` when `Bounties.slug` `design-fow-brand-kit` is missing. That script inserts the Christex Foundation sponsor, the user `christex_admin`, and 15 published listings. It skips the seed when the slug is already there. The seed script is not safe to run twice against an empty slug check, because a second insert reuses the sponsor and then fails on the unique slug.
7. It starts `pnpm dev -H 127.0.0.1 -p 3000` in its own process group. The extra flags are appended to the `dev` script, which is `cross-env NODE_ENV=development next dev`. A `--` before `-H` makes Next.js treat `-H` as a directory. Override the port with `VERIFY_PORT`. Override the database with `VERIFY_DATABASE_URL`. Override Redis with `VERIFY_REDIS_URL`.

`src/lib/redis.ts` throws at import when `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` is missing. Launch sets both to unused placeholders. The browse path does not call Upstash. `NEXT_PUBLIC_RPC_URL` is `example.invalid` and `NEXT_PUBLIC_RPC_WS_URL` is `wss://example.invalid`, because `src/components/providers.tsx` builds a Solana RPC URL from those values. `NEXTAUTH_SECRET` is a local placeholder. next-auth is not the login.

If `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, and `PRIVY_TEST_VERIFICATION_KEY` are already in the environment, launch copies them onto `NEXT_PUBLIC_PRIVY_APP_ID`, `PRIVY_APP_SECRET`, and `PRIVY_VERIFICATION_KEY`. When `NEXT_PUBLIC_PRIVY_APP_ID` is empty, launch sets it to `clverify00000000000000000`. When `PRIVY_APP_SECRET` is empty, launch sets it to `verify-local-not-a-privy-secret`. `PrivyProvider` throws unless the app id is a string of length 25, and `PrivyClient` throws when `appId` or `appSecret` is empty, so the public pages do not render without those two values. The placeholder is not a Privy application. `.run/env` sets `VERIFY_PRIVY_PLACEHOLDER=1` in that case. Restart the dev server after you replace the placeholder with a real app id. `NEXT_PUBLIC_*` values are read when `pnpm dev` starts.

Ready means both of these are true:

- `GET /earn/all` returns a body that contains `own cover`.
- `GET /api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc` returns JSON that contains `design-fow-brand-kit`.

A port that accepts TCP is not ready. The script prints `ready http://127.0.0.1:3000/earn/all` only after both checks pass. If they do not pass, it prints the server log, runs cleanup, and exits non-zero.

Two instances at once need a second checkout. Both would share `.next` in one checkout, and `next dev` will corrupt that directory. Give the second checkout its own `VERIFY_PORT`, its own `VERIFY_DATABASE_URL`, and its own `VERIFY_REDIS_URL` with a different Redis database number, for example `redis://127.0.0.1:6379/1`. BullMQ queue names `logicQueue` and `agentLogicQueue` are global inside one Redis database. Launch exits if the chosen port is already taken by a process this run did not start. Do not kill that process from this skill.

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
- `database=up` with MariaDB `VERSION()` starting `10.11`, plus a row for slug `design-fow-brand-kit`
- `redis=up` from `redis-cli ping`
- `auth=valid` when `VERIFY_PRIVY_PLACEHOLDER` is not `1`, `NEXT_PUBLIC_PRIVY_APP_ID` is 25 characters, `PRIVY_APP_SECRET` is non-empty, and `PRIVY_VERIFICATION_KEY` contains the PEM begin and end lines. `auth=blocked reason=placeholder` when launch filled the app id or the secret. Otherwise `auth=blocked` and the missing names. This checks shape. It does not call Privy.

`auth=blocked` does not fail the script. Public pages do not send a Privy token. Stop if you are about to drive sign-in, a submission, or the sponsor dashboard and the line says `auth=blocked`.

Exit 0 means the process, build, port, database, and Redis checks passed.

## Drive

Install the browser once, from the repo root:

```bash
npm install --prefix .cursor/skills/verify-future-of-work
node .cursor/skills/verify-future-of-work/node_modules/playwright/cli.js install chromium
```

Prefer `getByRole` with the accessible name. This repo has no `data-testid` attributes. Do not click by coordinates.

The mapped public drive is:

```bash
bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh
```

That script opens `/earn/all`, waits for the heading that contains `own cover`, waits for the link whose name matches `Design the Future of Work Brand Kit`, clicks the button named `Design`, opens the listing, and checks the level-1 heading `Design the Future of Work Brand Kit`. Selectors for the other features are in `features/`.

Sign-in, when the Privy test app exists, starts at `/earn/signin`. The button is `Continue with Email`. The email field placeholder is `Enter your email address`. The next button text is `Continue →`. The code step heading is `Enter OTP`. The same buttons are what `tests/e2e/journeys/01-talent-signin.spec.ts` on pull request 8 drives. There is no bypass. If `auth=blocked`, do not type a guessed code. Record the missing `PRIVY_TEST_*` names from that pull request and stop that feature.

A proof drives the path in the feature file. Do not call an internal setter, and do not add a route that exists only for the check.

## Evidence

Write proof under `.cursor/skills/verify-future-of-work/evidence/<feature-id>/<timestamp>/`. That directory is gitignored. Cleanup does not delete it.

`drive-browse.sh` writes:

- `board.png` and `board.aria.txt` after the board shows the seeded title
- `listing.png` and `listing.aria.txt` after the listing heading is visible
- `listings.json`, the body of `GET /api/listings?context=all&tab=all&category=Design&status=open&sortBy=Date&order=asc`
- `bounty-row.json`, the `Bounties` row for slug `design-fow-brand-kit`
- `report.txt`, the action lines and the resulting URL, API status, and database columns

Copy doctor stdout to `doctor.txt` in the same directory when you want the health check next to the proof.

For a path that writes, save the screen after the action and a second read of the row or file that changed. `scripts/seed-listings.mjs` does not insert `Submission` or `CreditLedger` rows. A journey that needs those rows fails until you run the seed script named in that feature file. Do not change the journey so the missing row is no longer required.

Mock only at a boundary the app already has. Privy, ZeroBounce, Resend, Cloudinary, and Solana RPC are external. This skill does not stub them inside the app. `/api/email/validate` already answers `{ isValid: true }` when `VERCEL_ENV` is not `production`, and then it still calls ZeroBounce because that handler does not return. There is no `SKIP_EMAIL_VALIDATION` flag on this branch.

## Cleanup

```bash
bash .cursor/skills/verify-future-of-work/scripts/cleanup.sh
```

The script reads `.run/pid` and signals that process group. It does not use `killall` or `pkill`. It does not stop MariaDB or Redis. It does not drop `fow_verify`. It does not delete `evidence/`. It removes the pid file.

Run cleanup after a failed launch too, so a half-started server does not keep the port. Launch already does that when the ready check fails.

## Helpers

From the repo root:

```bash
bash .cursor/skills/verify-future-of-work/scripts/launch.sh
bash .cursor/skills/verify-future-of-work/scripts/doctor.sh
bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh
bash .cursor/skills/verify-future-of-work/scripts/cleanup.sh
```

`scripts/sql.mjs` prints JSON rows for one SQL statement. `doctor.sh` and `launch.sh` call it. Example:

```bash
set -a
source .cursor/skills/verify-future-of-work/.run/env
set +a
node .cursor/skills/verify-future-of-work/scripts/sql.mjs "SELECT slug, title, status, isPublished FROM Bounties WHERE slug = 'design-fow-brand-kit'"
```

`scripts/register-mysql2.mjs` lets `scripts/seed-listings.mjs` import `mysql2`, which is not a dependency of the app. Launch passes it with `node --import`.

Skill packages are installed with npm, not pnpm, so the app lockfile stays unchanged:

```bash
npm install --prefix .cursor/skills/verify-future-of-work
```

Keep this skill current with `maintain-verification-skill` when routes or selectors change.

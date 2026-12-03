---
name: verify-future-of-work
description: Launch the Future of Work Next.js app and drive its web UI in a browser to prove a change. Use when a local run, a real user path, and saved evidence are needed.
---

# Verify Future of Work

The primary thing a person uses is the web UI. Pages live under `src/pages` on the Pages Router. API routes live under `src/pages/api` and `src/app/api` in the same Next.js process. This skill drives the web UI with Playwright. It does not add a test endpoint or an auth bypass.

Playwright journeys 1 to 4 are on the unmerged pull request [christex-foundation/future-of-work#8](https://github.com/christex-foundation/future-of-work/pull/8), in `tests/e2e/`. Do not edit `tests/e2e/` or `e2e/`. This branch does not contain that directory. The seed in `scripts/db.mjs` writes the same rows as `tests/e2e/seed.ts` on that pull request. When `tests/e2e/prepare.ts` is present, launch runs that file instead.

Read [features/README.md](features/README.md) before a drive. Use the feature file for the path you are proving.

## Launch

A fresh environment needs these before `launch.sh`. There is no `.nvmrc`. CI sets `node-version: 24` in `.github/workflows/ci.yml`. `package.json` `engines` is `>=24 <25`. pnpm is `10.34.9`.

1. Put Node 24 first on `PATH`. With nvm: `. "$HOME/.nvm/nvm.sh"` then `nvm install 24`, then export that version's `bin` directory ahead of any other `node`.
2. Install MariaDB 10.11 and Redis. On Ubuntu 24.04 the packages are `mariadb-server` (`1:10.11.14`) and `redis-server` (`5:7.0.15`).
3. If systemd is not pid 1, service start is denied. Start the processes directly:

```bash
sudo mkdir -p /var/run/mysqld
sudo chown mysql:mysql /var/run/mysqld
sudo -u mysql mariadbd \
  --datadir=/var/lib/mysql \
  --socket=/var/run/mysqld/mysqld.sock \
  --pid-file=/var/run/mysqld/mysqld.pid \
  --bind-address=127.0.0.1 \
  --port=3306 &

mkdir -p /tmp/redis-verify
redis-server --daemonize yes --bind 127.0.0.1 --port 6379 \
  --protected-mode yes --dir /tmp/redis-verify \
  --dbfilename dump.rdb --logfile /tmp/redis-verify/redis.log
```

Use `/tmp/redis-verify` when `/var/lib/redis` is not writable by the account that starts Redis.

4. Create an empty database. The default URL is `mysql://fow:fow@127.0.0.1:3306/fow_verify`. The script does not create the database.

```sql
CREATE DATABASE fow_verify CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'fow'@'127.0.0.1' IDENTIFIED BY 'fow';
GRANT ALL PRIVILEGES ON fow_verify.* TO 'fow'@'127.0.0.1';
FLUSH PRIVILEGES;
```

From the repo root, with Node 24 on `PATH`:

```bash
bash .cursor/skills/verify-future-of-work/scripts/launch.sh
```

What the script does, in order:

1. It writes `.cursor/skills/verify-future-of-work/.run/env` and does not write a repo `.env`.
2. It checks Redis with `redis-cli ping`.
3. It runs `pnpm install --frozen-lockfile` when `node_modules/next` is missing. `HUSKY=0` is set.
4. It applies the schema when `User` does not exist. `prisma/migrations` is gitignored and is absent on this branch, so the command is `pnpm exec prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script` piped to `pnpm exec prisma db execute --stdin`. When a migration directory with a migration folder exists, it runs `pnpm exec prisma migrate deploy` instead. It does not run `db push`.
5. It seeds with Prisma. If `tests/e2e/prepare.ts` exists, it runs `pnpm exec tsx tests/e2e/prepare.ts`. Otherwise it runs `node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .cursor/skills/verify-future-of-work/scripts/db.mjs seed`. That script uses `PrismaClient` and `@prisma/adapter-mariadb`. It deletes and recreates the `e2e-` rows, so a second launch does not duplicate them.
6. It starts `pnpm dev -H 127.0.0.1 -p 3000` in its own process group. The extra flags are appended to the `dev` script, which is `cross-env NODE_ENV=development next dev`. A `--` before `-H` makes Next.js treat `-H` as a directory. Override the port with `VERIFY_PORT`. Override the database with `VERIFY_DATABASE_URL`. Override Redis with `VERIFY_REDIS_URL`.

`src/lib/redis.ts` throws at import when `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` is missing. Launch sets both to unused placeholders. The browse path does not call Upstash. `NEXT_PUBLIC_RPC_URL` is `example.invalid` and `NEXT_PUBLIC_RPC_WS_URL` is `wss://example.invalid`, because `src/components/providers.tsx` builds a Solana RPC URL from those values. `NEXTAUTH_SECRET` is a local placeholder. next-auth is not the login.

If `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, and `PRIVY_TEST_VERIFICATION_KEY` are already in the environment, launch copies them onto `NEXT_PUBLIC_PRIVY_APP_ID`, `PRIVY_APP_SECRET`, and `PRIVY_VERIFICATION_KEY`. When `NEXT_PUBLIC_PRIVY_APP_ID` is empty, launch sets verification scaffolding `clverify00000000000000000`. When `PRIVY_APP_SECRET` is empty, launch sets verification scaffolding `verify-local-not-a-privy-secret`. `PrivyProvider` throws unless the app id is a string of length 25, and `PrivyClient` throws when `appId` or `appSecret` is empty. Those two values are not a Privy application. `.run/env` sets `VERIFY_PRIVY_PLACEHOLDER=1`. Restart the dev server after you replace the scaffolding with a real app id. `NEXT_PUBLIC_*` values are read when `pnpm dev` starts.

Ready means both of these are true:

- `GET /earn/all` returns a body that contains `own cover`.
- `GET /api/listings?context=all&tab=all&category=All&status=open&sortBy=Date&order=asc` returns JSON that contains `e2e-submit-0`.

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
- `database=up` with MariaDB `VERSION()` starting `10.11`, plus a row for slug `e2e-submit-0`
- `redis=up` from `redis-cli ping`
- `auth=valid` when `VERIFY_PRIVY_PLACEHOLDER` is not `1`, `NEXT_PUBLIC_PRIVY_APP_ID` is 25 characters, `PRIVY_APP_SECRET` is non-empty, and `PRIVY_VERIFICATION_KEY` contains the PEM begin and end lines. `auth=blocked reason=placeholder` when launch filled the verification scaffolding. Otherwise `auth=blocked` and the missing names. This checks shape. It does not call Privy.

`auth=blocked` does not fail the script. Public pages do not send a Privy token. Stop if you are about to drive sign-in, a submission, or the sponsor dashboard and the line says `auth=blocked`.

Exit 0 means the process, build, port, database, and Redis checks passed.

## Drive

`@playwright/test` is not a dependency of this branch. Pull request 8 adds `@playwright/test` at `1.65.1`. Until that pull request is merged, install the same browser package with pnpm:

```bash
pnpm dlx playwright@1.65.1 install chromium
```

`drive-browse.sh` runs that install when `import 'playwright'` fails, then loads `playwright/index.mjs` from the dlx directory. After the dependency is in the repo, the same script uses `pnpm exec playwright install chromium` and `import 'playwright'`.

Prefer `getByRole` with the accessible name. This repo has no `data-testid` attributes. Do not click by coordinates.

The mapped public drive is:

```bash
bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh
```

That script opens `/earn/all`, waits for the heading that contains `own cover`, waits for the link `E2E Open Listing 0`, checks that `E2E Completed Listing` is absent, clicks the button named `Development`, opens the listing, and checks the level-1 heading `E2E Open Listing 0`. Selectors for the other features are in `features/`.

Sign-in, when the Privy test app exists, starts at `/earn/signin`. The button is `Continue with Email`. The email field placeholder is `Enter your email address`. The next button text is `Continue →`. The code step heading is `Enter OTP`. The same buttons are what `tests/e2e/journeys/01-talent-signin.spec.ts` on pull request 8 drives. There is no bypass. If `auth=blocked`, do not type a guessed code. Record the missing `PRIVY_TEST_*` names from that pull request and stop that feature.

A proof drives the path in the feature file. Do not call an internal setter, and do not add a route that exists only for the check.

## Evidence

Write proof under `.cursor/skills/verify-future-of-work/evidence/<feature-id>/<timestamp>/`. That directory is gitignored. Cleanup does not delete it.

`drive-browse.sh` writes:

- `board.png` and `board.aria.txt` after the board shows `E2E Open Listing 0`
- `listing.png` and `listing.aria.txt` after the listing heading is visible
- `listings.json`, the body of `GET /api/listings?context=all&tab=all&category=Development&status=open&sortBy=Date&order=asc`
- `bounty-row.json`, the Prisma row for slug `e2e-submit-0`
- `report.txt`, the action lines and the resulting URL, API status, and database columns

Copy doctor stdout to `doctor.txt` in the same directory when you want the health check next to the proof.

For a path that writes, save the screen after the action and a second read of the row that changed. The seed inserts a `Pending` submission on `e2e-review-0` and `e2e-review-1`. It does not insert a `CreditLedger` row. Do not change a journey so a missing credit is no longer required.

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

`scripts/db.mjs` is the Prisma seed and the read-only row check. Source `.run/env` first.

```bash
set -a
source .cursor/skills/verify-future-of-work/.run/env
set +a
node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .cursor/skills/verify-future-of-work/scripts/db.mjs status
node --experimental-strip-types --disable-warning=MODULE_TYPELESS_PACKAGE_JSON .cursor/skills/verify-future-of-work/scripts/db.mjs row e2e-submit-0
```

Keep this skill current with `maintain-verification-skill` when routes or selectors change.

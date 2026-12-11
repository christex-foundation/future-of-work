<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Restore the staging database

Run this after the Neon `staging` branch exists (FND-32). Do not run it against production.

## Before you start

You need the GitHub Environment `staging`, the secret `STAGING_DATABASE_URL_UNPOOLED`, and the variable `STAGING_NEON_ENDPOINT`.

## Restore

1. In the Neon console, open the FoW project and the `staging` branch.
2. Restore from a snapshot or point in time onto a new branch. Do not restore onto production.
3. Point `STAGING_DATABASE_URL_UNPOOLED` at the restored branch. Keep the value out of the shell history when you can.
4. Confirm the URL host matches `STAGING_NEON_ENDPOINT`:

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/assert-staging-database-url.mjs
```

The command prints a reason token on failure. It does not print the URL.

5. Apply migrations, then load synthetic data:

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" DATABASE_URL_UNPOOLED="$STAGING_DATABASE_URL_UNPOOLED" pnpm exec prisma migrate deploy
SEED_ALLOW=staging STAGING_NEON_ENDPOINT="$STAGING_NEON_ENDPOINT" DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" DATABASE_URL_UNPOOLED="$STAGING_DATABASE_URL_UNPOOLED" pnpm db:seed
```

6. Scan, then smoke. If Preview protection is on, set `VERCEL_AUTOMATION_BYPASS_SECRET` in the environment that runs smoke. Set `PRODUCTION_HOST` in that same environment. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach. Do not put the secret or host names in the repository.

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/staging-checks.mjs scan
STAGING_BASE_URL="$STAGING_BASE_URL" VERCEL_AUTOMATION_BYPASS_SECRET="$VERCEL_AUTOMATION_BYPASS_SECRET" PRODUCTION_HOST="$PRODUCTION_HOST" node scripts/staging-checks.mjs smoke
```

You should see `pass synthetic-scan` and `pass` lines for healthz, home, robots, listing, image, signin, and session. Email may `skip` when `MAIL_CAPTURE_SECRET` is unset or `/api/email/captured` is 404. If `STAGING_BASE_URL` is unset, smoke prints `skip` and exits 0.

## Stop

Leave production URLs and keys unchanged. Delete the restore branch when the drill is done.

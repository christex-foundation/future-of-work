<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Take a portable dump of staging

Run this after the Neon `staging` branch exists (FND-32). The target is a local Postgres 17 database. Do not dump production.

## Dump

1. Confirm the source URL host matches `STAGING_NEON_ENDPOINT`:

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/assert-staging-database-url.mjs
```

The command prints a reason token on failure. It does not print the URL.

2. Scan the source. It must stay synthetic-only:

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/staging-checks.mjs scan
```

You should see `pass synthetic-scan`. The scan prints table names and counts. It does not print emails, slugs, or hosts. This runbook only uses `scan`, so it does not need `VERCEL_AUTOMATION_BYPASS_SECRET` or `PRODUCTION_HOST`. Live HTTP drills do. Set `PRODUCTION_HOST` in those drill environments. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach.

3. Dump schema and data to a local file. Keep the file off the repository and off shared disks. Pass the URL in the environment, not on the command line:

```bash
PGDATABASE="$STAGING_DATABASE_URL_UNPOOLED" pg_dump --no-owner --format=custom --file=staging.dump
```

4. Restore into an empty local database:

```bash
PGHOST=127.0.0.1 createdb fow_portability
PGHOST=127.0.0.1 pg_restore --no-owner --dbname=fow_portability staging.dump
```

5. Scan the restored copy. Local hosts are allowed. It must stay synthetic-only:

```bash
DATABASE_URL='postgresql://127.0.0.1:5432/fow_portability' node scripts/staging-checks.mjs scan
```

You should see `pass synthetic-scan`.

6. Delete `staging.dump` and drop `fow_portability` when the drill is done.

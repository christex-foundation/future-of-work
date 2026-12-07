# Take a portable dump of staging

Run this after the Neon `staging` branch exists (FND-32). The target is a local Postgres 17 database. Do not dump production.

## Dump

1. Confirm the source URL host matches `STAGING_NEON_ENDPOINT`:

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/assert-staging-database-url.mjs
```

2. Dump schema and data to a local file. Keep the file off the repository and off shared disks:

```bash
pg_dump --no-owner --format=custom --file=staging.dump "$STAGING_DATABASE_URL_UNPOOLED"
```

3. Restore into an empty local database:

```bash
createdb fow_portability
pg_restore --no-owner --dbname=postgresql://127.0.0.1:5432/fow_portability staging.dump
```

4. Scan the restored copy. It must stay synthetic-only:

```bash
DATABASE_URL='postgresql://127.0.0.1:5432/fow_portability' node scripts/staging-checks.mjs scan
```

You should see `pass synthetic-scan`. The scan prints table names and counts. It does not print emails, slugs, or hosts.

5. Delete `staging.dump` and drop `fow_portability` when the drill is done.

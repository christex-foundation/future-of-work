<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Roll back a staging deployment

Run this after the Vercel custom environment `staging` exists (FND-32). Production stays on `main`. Do not promote a staging rollback to production.

## Roll back

1. In the Vercel project, open the `staging` environment and the deployment you want to undo.
2. Promote the previous ready deployment for `staging`. Do not create a new production deployment.
3. Wait until that deployment is Ready.
4. Point `STAGING_BASE_URL` at the staging origin. Do not put the value in the repository.
5. If Preview protection is on, set `VERCEL_AUTOMATION_BYPASS_SECRET` in that same environment. Set `PRODUCTION_HOST` there too. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach. Do not put the secret or host names in the repository.
6. Run the checks. Each live HTTP command aborts unless `GET /` returns `X-Robots-Tag: noindex`:

```bash
STAGING_BASE_URL="$STAGING_BASE_URL" VERCEL_AUTOMATION_BYPASS_SECRET="$VERCEL_AUTOMATION_BYPASS_SECRET" PRODUCTION_HOST="$PRODUCTION_HOST" node scripts/staging-checks.mjs smoke
STAGING_BASE_URL="$STAGING_BASE_URL" VERCEL_AUTOMATION_BYPASS_SECRET="$VERCEL_AUTOMATION_BYPASS_SECRET" PRODUCTION_HOST="$PRODUCTION_HOST" node scripts/staging-checks.mjs headers
STAGING_BASE_URL="$STAGING_BASE_URL" VERCEL_AUTOMATION_BYPASS_SECRET="$VERCEL_AUTOMATION_BYPASS_SECRET" PRODUCTION_HOST="$PRODUCTION_HOST" node scripts/staging-checks.mjs rate-limit
```

You should see `pass` for healthz, home, robots, security headers, noindex, healthz no-store, immutable banner cache, and a 429 from `/api/og/get`. Each rate-limit request sends a distinct forged `X-Forwarded-For` and `X-Real-IP`. A 429 means those headers did not mint a new bucket.

If `STAGING_BASE_URL` is unset, each command prints `skip` and exits 0. An unset `VERCEL_AUTOMATION_BYPASS_SECRET` does not fail the script.

## Stop

Leave the production deployment on `main` unchanged.

<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Roll back a staging deployment

Staging is the `develop` branch on its stable branch-assigned Vercel domain. That domain is `$STAGING_URL`. Read it from the GitHub Actions repo variable `vars.STAGING_URL`. There is no custom Vercel environment. Vercel Instant Rollback covers production. It does not cover staging.

Production stays on `main`. Do not promote a staging rollback to production.

## Find the previous good develop deployment

Open **Deployments** in the Vercel dashboard. Filter the list to branch `develop`. Or run `vercel ls` and keep rows for that branch. Use the last Ready deployment from `develop` before the bad one.

## Roll back

1. Point `$STAGING_URL` at that deployment:

```bash
vercel alias set <previous-develop-deployment-url> "$STAGING_URL"
```

2. Request `GET /healthz` on `$STAGING_URL`:

```bash
curl -sI "$STAGING_URL/healthz"
```

Confirm HTTP 200 and `X-Robots-Tag: noindex`.

The next push to `develop` moves the alias forward again. To hold a rollback, do not merge to `develop` until the fix lands.

## Stop

Leave the production deployment on `main` unchanged.

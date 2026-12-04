# Load synthetic QA data

Use this after migrations on an empty local or staging database. The seed is the R0 data step for journeys J1 through J13.

## What you get

The seed upserts synthetic rows only. Emails use `example.com`. Slugs and usernames start with `qa-`. There are no real people or organisations.

- Two sponsors, each with a business-member user
- Three talent users
- One admin user (`role` `GOD`) who is a member of QA Sponsor Alpha, with `currentSponsorId` set so `/earn` and the sponsor dashboard stay usable
- Listings and filled talent profiles use the app skill shape (`Frontend` / `React`) so Development and Frontend filters match
- Six listings: open bounty, open project, winners-announced bounty (`status` `OPEN`, `isWinnersAnnounced` true, so the dashboard shows Payment Pending), draft, plus an open bounty and open project on the second sponsor. Projects have eligibility questions. Every listing has a synthetic `pocSocials` email. Sponsor members have `telegram`, and sponsors have `entityName`.
- Comments on three listings
- Two bounty templates (bounty and project)
- One `TokenMetadata` row for `USDC`

A second run with the same env converges to the same rows.

## Command

Apply migrations first:

```bash
pnpm exec prisma generate
pnpm exec prisma migrate deploy
```

Then load the seed:

```bash
SEED_ALLOW=staging pnpm db:seed
```

`pnpm db:seed` runs `prisma db seed`, which runs `tsx prisma/seed.ts` from `prisma.config.ts`.

You should see one log line per subject env var, then a JSON object of row counts.

## Safety

The seed exits without writing when any of these is true:

- `SEED_ALLOW` is not the exact value `staging`
- `NODE_ENV`, `VERCEL_ENV`, or `APP_ENV` is `production`
- `PRODUCTION_DATABASE_URL` is set and its host matches `DATABASE_URL`

Do not set `SEED_ALLOW=staging` in a production environment.

## Login subjects

The seed does not call an auth vendor. Optional env vars fill the User column that currently stores the login subject:

| Env var                | Seed user                      |
| ---------------------- | ------------------------------ |
| `SEED_TALENT_SUBJECT`  | `qa-talent-1@example.com`      |
| `SEED_SPONSOR_SUBJECT` | `qa-sponsor-alpha@example.com` |
| `SEED_ADMIN_SUBJECT`   | `qa-admin@example.com`         |

When a var is unset, that user is created unlinked with a synthetic `seed:<key>` subject. Never commit the values. Change the mapping in `prisma/seed.ts` (`AUTH_SUBJECT_FIELD`) if the column name changes.

# Load synthetic QA data

Use this after migrations on an empty local or staging database. The seed is the R0 data step for journeys J1 through J13.

## What you get

The seed upserts synthetic rows only. Emails use `example.com` unless a Privy test email env var is set. Slugs and usernames start with `qa-`. There are no real people or organisations.

| Fixture | Key | Journey |
| --- | --- | --- |
| QA Sponsor Alpha and QA Sponsor Beta, both verified, each with its own listings | `qa-sponsor-alpha`, `qa-sponsor-beta` | J3 isolation |
| `qa-sponsor-alpha@example.com` is a member of both businesses | `UserSponsors` for Alpha and Beta | J3 business switch |
| QA Sponsor Pending, `isVerified` false, one member, no listings | `qa-sponsor-pending` | J4 unpublished until approved |
| Three talent users. `qa-talent-1` holds referral code `qarefer`. `qa-talent-2` has `referredById` set to that user | `referralCode`, `referredById` | J9 |
| `qa-talent-3` has three `CreditLedger` `SUBMISSION` rows of `change` `-1` for the current UTC month | `qa-talent-3@example.com` | J6 out of credits |
| Admin (`role` `GOD`) on QA Sponsor Alpha | `qa-admin@example.com` | J1, admin paths |
| Nine listings, two templates, USDC token, three comments, four submissions | slugs `qa-open-bounty` and the rest | J4 to J8, J12, J13 |

Listings and filled talent profiles use the app skill shape (`Frontend` / `React`) so Development and Frontend filters match. Projects have eligibility questions. Every listing has a synthetic `pocSocials` email. Sponsor members have `telegram`, and sponsors have `entityName`. The winners-announced bounty stays `status` `OPEN` and `isWinnersAnnounced` true, so the dashboard shows Payment Pending.

Stable listing ids use the seed `ID` map (`00000000-0000-4000-a000-` plus 12 hex digits):

| Fixture | Slug | Id | Journey |
| --- | --- | --- | --- |
| Open paid task on Alpha | `qa-open-bounty` | `00000000-0000-4000-a000-000000000040` | J4–J6 |
| Open project on Alpha | `qa-open-project` | `00000000-0000-4000-a000-000000000041` | J5 |
| Winners already announced on Alpha | `qa-winners-bounty` | `00000000-0000-4000-a000-000000000042` | J7, J13 |
| Draft on Alpha | `qa-draft-bounty` | `00000000-0000-4000-a000-000000000043` | J4 |
| Open paid task on Beta | `qa-open-bounty-beta` | `00000000-0000-4000-a000-000000000044` | J3 |
| Open project on Beta | `qa-open-project-beta` | `00000000-0000-4000-a000-000000000045` | J3 |
| Closed paid task, two pending submissions, winners not picked | `qa-winners-pending` | `00000000-0000-4000-a000-000000000046` | J7 I242-11 |
| Published 300-character title on Alpha | `qa-share-card-long-title` | `00000000-0000-4000-a000-000000000047` | J12 I274-5 |
| Published Arabic-plus-Krio title on Alpha | `qa-share-card-non-latin` | `00000000-0000-4000-a000-000000000048` | J12 I274-5 |

`qa-winners-pending` is published on Alpha, `status` `OPEN`, deadline in the past, `isWinnersAnnounced` false. Submissions `00000000-0000-4000-a000-000000000072` (`qa-talent-1`) and `00000000-0000-4000-a000-000000000073` (`qa-talent-2`) start Pending with no winner position. Announcing that listing is one-shot. Every seed run resets it: winner positions and announced flags, winner-announcement comments, captured winner mail (`resend_logs` / `email_logs` for this listing id), and credit or referral rows announce wrote for those submissions.

`qa-share-card-long-title` has a title of exactly 300 characters. `qa-share-card-non-latin` has title `مهمة مدفوعة: Mek wi tek di wok kam`.

A second run with the same env converges to the same rows. Credit debit rows keep the same ids and move `effectiveMonth` to the current UTC month.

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

- `SEED_ALLOW` is not the exact value `staging` after trim. `STAGING` does not match.
- `NODE_ENV`, `VERCEL_ENV`, or `APP_ENV` is `production` after trim, in any case
- `PRODUCTION_DATABASE_URL` is set and a host on `DATABASE_URL` matches a host on that URL after stripping a `-pooler` suffix and ignoring letter case. Query `host` and `hostname` values count.
- `PRODUCTION_DATABASE_URL` is unset and `DATABASE_URL` fails `assertStagingDatabaseUrl` with `STAGING_NEON_ENDPOINT`

The guard reads `DATABASE_URL` only. That is the URL the Prisma client uses. `DATABASE_URL_UNPOOLED` is ignored.

When `PRODUCTION_DATABASE_URL` is unset, set `STAGING_NEON_ENDPOINT` so it matches the `DATABASE_URL` host. For local Postgres, use the host from `DATABASE_URL`, such as `127.0.0.1`. The match rule is the same as [assert-staging-database-url](../scripts/assert-staging-database-url.mjs): the host equals that value, or starts with that value plus a dot.

Do not set `SEED_ALLOW=staging` in a production environment.

## Login subjects

The seed does not call an auth vendor. Optional env vars fill the User column that currently stores the login subject:

| Env var                | Seed user                      |
| ---------------------- | ------------------------------ |
| `SEED_TALENT_SUBJECT`  | `qa-talent-1@example.com`      |
| `SEED_SPONSOR_SUBJECT` | `qa-sponsor-alpha@example.com` |
| `SEED_ADMIN_SUBJECT`   | `qa-admin@example.com`         |

When a var is unset, that user is created unlinked with a synthetic `seed:<key>` subject. Never commit the values. Change the mapping in `prisma/seed.ts` (`AUTH_SUBJECT_FIELD`) if the column name changes.

## Login emails

Optional env vars override the example.com emails on the three linked seed users so `/api/user` matches the Privy test login:

| Env var                     | Seed user          |
| --------------------------- | ------------------ |
| `PRIVY_TEST_TALENT_EMAIL`   | `qa-talent-1`      |
| `PRIVY_TEST_BUSINESS_EMAIL` | `qa-sponsor-alpha` |
| `PRIVY_TEST_ADMIN_EMAIL`    | `qa-admin`         |

Unset or blank values keep `{key}@example.com`. Set values are trimmed and lower-cased. Never commit the values. Other seed users always keep their example.com emails.

## Seed staging from Actions

Open the Actions tab and run `.github/workflows/seed-staging.yml`. It does not run on a push, a pull request, or a schedule.

Select the `develop` branch. The job fails on any other ref.

Set the input `confirm` to `seed-staging`. The job fails on any other value.

The job uses the GitHub Environment `staging`. Set the secret `STAGING_DATABASE_URL_UNPOOLED` to the unpooled staging database URL. Set the variable `STAGING_NEON_ENDPOINT` to a value specific to staging. The full endpoint id is enough. The guard checks the URL authority host and any `host` or `hostname` query values. Each must equal that variable, or start with that variable plus a dot. The URL must have no leading or trailing space.

Optional Environment `staging` secrets, names only: `SEED_TALENT_SUBJECT`, `SEED_SPONSOR_SUBJECT`, `SEED_ADMIN_SUBJECT`, `PRIVY_TEST_TALENT_EMAIL`, `PRIVY_TEST_BUSINESS_EMAIL`, `PRIVY_TEST_ADMIN_EMAIL`. The seed steps pass them through, the same way `tick.yml` reads the email names. An empty or missing `SEED_*_SUBJECT` secret leaves that user unlinked. An empty or missing `PRIVY_TEST_*_EMAIL` secret keeps the `{key}@example.com` fallback. The env-matrix marks those three `SEED_*_SUBJECT` names optional in staging and forbidden in development, preview, and production. Do not set any other `*_SUBJECT` name.

Checkout, then the guard, then `jdx/mise-action` and `pnpm install`, then seed and counts. The guard runs on the runner's preinstalled Node with Node built-ins only. Install uses `postgresql://placeholder@localhost:5432/placeholder` for `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Only the guard, seed, and count steps receive the staging secrets. The seed steps also receive `STAGING_NEON_ENDPOINT` and unset `PRODUCTION_DATABASE_URL`, so `assertSeedAllowed` uses the same staging marker as the guard script.

The workflow runs `pnpm db:seed` twice with `SEED_ALLOW=staging`. It counts public tables after each run. It fails when a table name or a row count differs.

## Scan after seed

Once staging exists, confirm the URL host matches `STAGING_NEON_ENDPOINT`, then scan. The scan prints table names and counts. It does not print emails or slugs.

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/assert-staging-database-url.mjs
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/staging-checks.mjs scan
```

You should see `pass synthetic-scan`. An unset `DATABASE_URL` prints `skip` and exits 0.

The other staging checks (`smoke`, `headers`, `rate-limit`, `env-matrix`) are `node scripts/staging-checks.mjs <command>`. Live HTTP commands need `STAGING_BASE_URL`. If Preview protection is on, set `VERCEL_AUTOMATION_BYPASS_SECRET` in the environment that runs those commands. Set `PRODUCTION_HOST` in that same environment. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach. Do not put the secret or host names in the repository. See [Deployment](architecture/deployment.md) and the runbooks under `docs/runbooks/`.

`env-matrix` for staging and preview does not require `RESEND_API_KEY`. That name is forbidden in those slots. Staging must not send real mail. The app captures outbound mail outside production and logs only the template name. Set `MAIL_CAPTURE` and `MAIL_CAPTURE_SECRET` on the Preview slot for the develop branch when Playwright must read captured bodies. [ADR-0046](adr/0046-staging-mail-capture.md).

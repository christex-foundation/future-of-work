<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Secrets inventory

This is the starter inventory for exit-bar S3 and spec R-23. It lists names only. It does not list values, account names, hostnames, project ids, deployment ids, bucket names, or emails.

Rows come from the env matrix in `scripts/staging-checks.mjs` (`MATRIX_ROWS` and `GITHUB_STAGING_NAMES`) and from the names in `.env.example`. `WEBHOOK_SECRET` is not in that matrix. It is listed because `src/lib/webhook.ts` reads it. `src/lib/env.ts` validates `APP_ENV`, `NEXT_PUBLIC_SITE_URL`, and `AGENT_EMAIL_DOMAIN`. Those three are public. They are not rows here.

The env matrix slot `development` is local in this file. Need letters in the script are required, optional, or forbidden.

## Owner and store

Owner is a role, not a person.

- **CTO.** Vendor accounts listed in spec §16.6.
- **Tech Lead.** Seed and CI names that §16.6 does not list.

Store types used here:

- `Vercel project env` for app secrets on preview, staging, and production. Spec §16.3 and S3 require those hosting entries to be sensitive variables.
- `local .env` for a developer machine. Copy names from `.env.example`. Do not commit values.
- `GitHub Actions secret` and `GitHub Actions variable` for the staging seed workflow, including optional `SEED_*_SUBJECT` secrets, and for the daily org security-check App.

This file does not add a rotation policy. A rotation note appears only where another repo doc already states one. Spec R-24 is the general rule: rotate inherited keys before G1, and rotate every key again at handover.

## Mail capture and `RESEND_API_KEY`

Staging, preview, and local must not set `RESEND_API_KEY`. The env matrix forbids that name in those slots. `sendEmail` in `src/features/emails/utils/resend.ts` sends through Resend only when `APP_ENV` is `production`. Any other value, including unset, captures the send and logs the template name. The function does not call the provider.

That rule is in [ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md), [deployment](../architecture/deployment.md), `CONTRIBUTING.md`, and `.env.example`. ADR-0046 is the staging mail-capture record. This inventory does not add a capture policy.

## App secrets

| Name | Purpose | Owner | Local | Preview | Staging | Production | Store | Rotation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `DATABASE_URL` | Pooled Postgres URL for app traffic | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `DATABASE_URL_UNPOOLED` | Direct Postgres URL for migrate and Prisma CLI | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `PRIVY_APP_SECRET` | Privy server secret for sign-in | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `PRIVY_VERIFICATION_KEY` | Privy JWT verification key | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `STEP_UP_COOKIE_SECRET` | HMAC secret for the signed admin step-up cookie | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `CLOUDINARY_API_KEY` | Cloudinary API key for uploads | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret for signed uploads | CTO | required | required | required | required | local `.env`, and Vercel project env | |
| `RESEND_API_KEY` | Resend send key. Production only. Other slots capture mail | CTO | forbidden | forbidden | forbidden | required | Vercel project env | |
| `WEBHOOK_SECRET` | Verifies the provider signature on `POST /api/email/webhook` | CTO | used | used | used | used | local `.env`, and Vercel project env | |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST URL for cache and rate limits | CTO | optional | optional | required | required | local `.env` when set, and Vercel project env | |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token. Set with the URL, or set neither | CTO | optional | optional | required | required | local `.env` when set, and Vercel project env | |
| `TRUSTED_PROXY_IPS` | Reverse-proxy addresses off Vercel. Ignored when `VERCEL=1` | Tech Lead | optional | forbidden | forbidden | forbidden | local `.env` | |
| `FEEPAYER_PRIVATE_KEY` | Signs Solana fee payments in the kept wallet route | CTO | optional | forbidden | forbidden | optional | local `.env` when set, and Vercel project env | Spec §10, R-23, and K25 require a named owner and a rotation date. Production only. Spec §16.2 moves it to the DC secret store at handover. |
| `OPENROUTER_API_KEY` | OpenRouter key for AI task writing and review | CTO | optional | optional | optional | optional | local `.env` when set, and Vercel project env | |
| `SENTRY_DSN` | Sentry DSN. The SDK starts only for the EU ingest | CTO | optional | optional | optional | optional | local `.env` when set, and Vercel project env | |
| `JUPITER_API_KEY` | Jupiter key for token prices | CTO | optional | optional | optional | optional | local `.env` when set, and Vercel project env | |
| `SEED_TALENT_SUBJECT` | Optional login subject for the talent seed user | Tech Lead | forbidden | forbidden | optional | forbidden | GitHub Actions secret | |
| `SEED_SPONSOR_SUBJECT` | Optional login subject for the sponsor-member seed user | Tech Lead | forbidden | forbidden | optional | forbidden | GitHub Actions secret | |
| `SEED_ADMIN_SUBJECT` | Optional login subject for the admin seed user | Tech Lead | forbidden | forbidden | optional | forbidden | GitHub Actions secret | |
| `PRODUCTION_DATABASE_URL` | Seed guard. Seed refuses when a host on `DATABASE_URL` matches a host on this URL | Tech Lead | optional | forbidden | forbidden | forbidden | local `.env` | |

Upstash is a pair. Staging and production require both names. Local and preview may set both or neither. One name alone fails at startup. [ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md).

`FEEPAYER_PRIVATE_KEY` is optional in the production slot of the script. Spec §10 still says it is a production-only sensitive variable and must not be set in staging or preview.

`WEBHOOK_SECRET` is not in `MATRIX_ROWS`. `src/lib/webhook.ts` reads it at import. The four slots say used, not required, because the env matrix does not classify this name. Repo docs do not state a rotation note for it.

The three `SEED_*_SUBJECT` names are optional in staging and forbidden in local, preview, and production. The seed workflow reads them as GitHub Environment `staging` secrets. An empty value leaves that seed user unlinked.

## GitHub Actions staging names

These two names are in `GITHUB_STAGING_NAMES`. They are not Vercel app environment variables for local, preview, staging, or production. The seed workflow `.github/workflows/seed-staging.yml` reads them from the GitHub Environment `staging`.

| Name | Purpose | Owner | Environments | Store | Rotation |
| --- | --- | --- | --- | --- | --- |
| `STAGING_DATABASE_URL_UNPOOLED` | Unpooled staging database URL for the manual seed job | Tech Lead | GitHub Environment `staging` only | GitHub Actions secret | |
| `STAGING_NEON_ENDPOINT` | Staging marker for the seed URL guard | Tech Lead | GitHub Environment `staging` only. Local seed when `PRODUCTION_DATABASE_URL` is unset | GitHub Actions variable, and local `.env` when seeding | |

## GitHub Actions org security-check names

These two names are not Vercel app environment variables. `.github/workflows/org-security-check.yml` reads them as a repository variable and a repository secret. Empty values fail the job with `Org security-check GitHub App secrets are unset.` They are unset until the App is installed. Do not put values, app ids, installation ids, or private keys in the repository.

| Name | Purpose | Owner | Store | Rotation |
| --- | --- | --- | --- | --- |
| `ORG_SECURITY_APP_CLIENT_ID` | GitHub App client id for the daily org security-check | Tech Lead | GitHub Actions variable | |
| `ORG_SECURITY_APP_PRIVATE_KEY` | GitHub App private key for the daily org security-check | Tech Lead | GitHub Actions secret | |

## Not in this list

Public env-matrix names are not secrets. They stay in `MATRIX_ROWS` and `.env.example`.

Workflow secrets that are not in the env matrix are omitted. `env-matrix --check-example` does not scan `.github/workflows`.

Drill-only names such as `STAGING_BASE_URL` and `VERCEL_AUTOMATION_BYPASS_SECRET` live in the operator environment that runs `scripts/staging-checks.mjs`. They are not `MATRIX_ROWS` entries.

Removed integrations in spec §16.5 and R-23 must stay unset. They have no row here.

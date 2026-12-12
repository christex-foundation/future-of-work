# ADR-0021: Read APP_ENV and the site URL once

- Status: Accepted
- Date: 2026-11-28
- Deciders: recorded with the env-helper change
- Relates to: [ADR-0004](0004-hosting-on-prem-primary-cloud-standby-cdn.md), [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md), [ADR-0046](0046-staging-mail-capture.md), [architecture diagrams](../architecture/README.md)

Updated: cleanup PR 5 removes the outside email validator. Sign-up checks syntax and blocked domains.

## Context and problem statement

This fork does not run as Superteam Earn on Vercel. `VERCEL_ENV` is unset on the on-prem primary, so checks written for Vercel preview versus production take the non-production branch: robots disallow the whole site, sitemap generation returns nothing, Cloudinary folders get a `-dev` suffix, and email validation used to skip ZeroBounce. The public origin fell back to `https://superteam.fun`.

## Decision drivers

- One place that fails fast when the deployment is misconfigured
- Production must not boot with email validation skipped
- The site's own URLs come from configuration, not from Superteam's hostname
- Keep the helper small

## Considered options

1. Keep `VERCEL_ENV` and `NEXT_PUBLIC_VERCEL_ENV`
2. **Read `APP_ENV` and `NEXT_PUBLIC_SITE_URL` in `src/lib/env.ts` (chosen)**
3. Wait for `src/sldtp/platform/env.ts` and change nothing until the strip

## Decision outcome

Option 2. `src/lib/env.ts` is the boot read until `src/sldtp/platform` exists.

- `APP_ENV` is required and is `development`, `test`, `staging`, `preview`, or `production`. `preview` is not production. It gets the same noindex rules as `staging`, and `SKIP_EMAIL_VALIDATION` is allowed. `NEXT_PUBLIC_SITE_URL` is required in production. `getSiteUrl()` reads only `NEXT_PUBLIC_SITE_URL`. Outside production, `next.config.ts` injects `NEXT_PUBLIC_SITE_URL` as `https://${VERCEL_URL}` when the site URL is unset and `VERCEL_URL` is set.
- Loading the module throws when `APP_ENV` is `production` and `SKIP_EMAIL_VALIDATION=true`. It also throws when production has `MAIL_CAPTURE` or `MAIL_CAPTURE_SECRET` set, or when `MAIL_CAPTURE=true` without the secret ([ADR-0046](0046-staging-mail-capture.md)). `POST /api/email/validate` calls ZeroBounce unless that flag is `true`, and it returns on the skip path. Outbound mail uses the same `APP_ENV` signal: `sendEmail` sends through the provider only when the value is `production`. It does not import this module, so an unset `APP_ENV` captures instead of throwing.
- The boot check runs when Node loads the module (`next dev`, `next build`, and `next start`).
- `APP_ENV` and `NEXT_PUBLIC_SITE_URL` are read at build time. Each environment gets its own `next build`. Do not promote a build from one environment to another. The browser bundle does not run the boot check, and it must not call `getAppEnv()`.
- Indexing is allowed only when `APP_ENV` is `production`. Other values get `X-Robots-Tag: noindex` and `robots.txt` of `Disallow: /`. Non-production serves the same sitemap as production; staging is protected by noindex and robots disallow. There is no empty sitemap. This replaces the Vercel preview check.
- Cloudinary upload folders keep a `-dev` suffix unless `APP_ENV` is `production`. The signed upload is created on the server, where `APP_ENV` is set.
- `getSiteUrl()` has no Superteam hostname fallback. Canonical URLs, share links, profile links, Open Graph asset URLs, and the same-app host check use it.
- `AGENT_EMAIL_DOMAIN` is the agent registration email host. Required in staging, preview, and production. development and test fall back to `agents.example.invalid`. `resolveAgentEmailDomain()` in `src/lib/agent-email-domain.ts` has no Superteam hostname fallback. A value with `@` or a URI scheme throws. `next.config.ts` calls it at process load, the same way it reads `APP_ENV`. `getAgentEmailDomain()` in `src/lib/env.ts` reads the same helper.
- Earn-only `VERCEL_ENV` branches are removed, not reimplemented. PostHog survey ids, Airtable payment category ids, and the Telegram bot URL stay on the value this fork already used when `VERCEL_ENV` was unset. Conversion popups stay behind `CONVERSION_POPUPS_ENABLED`.
- Privy `loginMethods` is `['email']`. The sign-in screen offers Continue with Email.

### Consequences

- Good: a production process cannot silently skip email validation or advertise `superteam.fun`. Staging is not indexed.
- Bad: `APP_ENV` and `NEXT_PUBLIC_SITE_URL` are read at build time. Rebuild to change them. Never promote a build across environments. `headers()`, `/robots.txt`, and the sitemap stay as they were at `next build`. The browser must not call `getAppEnv()`.
- Outside production, `next.config.ts` sets `NEXT_PUBLIC_SITE_URL` to `https://${VERCEL_URL}` when the site URL is unset and `VERCEL_URL` is set. Production still requires `NEXT_PUBLIC_SITE_URL`. `getSiteUrl()` does not read `APP_ENV`.
- The env-matrix preview slot treats `NEXT_PUBLIC_SITE_URL` as optional because `next.config.ts` derives it. Staging and production still require it.

### Confirmation

`src/lib/env.test.ts` covers a missing variable, the production `SKIP_EMAIL_VALIDATION` guard, and a successful read. `rg VERCEL_ENV` over `src/` and `next.config.ts` returns nothing.

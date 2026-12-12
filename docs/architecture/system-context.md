# System context

Checked against `develop` at `b6c208cf6` (27 Nov 2026). **Planned** sections are the March 2027 beta from the accepted ADRs. They are not built.

The inherited app is one Next.js 16.4.6 process (React 19.2.4, TypeScript 5.8.3, Tailwind 4). Every UI page is the Pages Router. Identity for login is Privy. Data is Prisma 7.10.1 on Postgres 17 through `@prisma/adapter-pg` ([ADR-0031](../adr/0031-neon-postgres-with-prisma-adapter-pg.md)). Around that core the tree still calls Solana, Cloudinary, Resend, Upstash, BullMQ, PostHog, OpenRouter, and other SaaS. `src/sldtp/` does not exist yet.

## Current

```mermaid
flowchart LR
  talent(["Talent"])
  sponsor(["Sponsor"])
  god(["GOD-role admin"])
  app["future-of-work<br>Next.js 16.4.6"]
  privy[["Privy login"]]
  sol[["Solana RPC and wallets"]]
  saas[["Cloudinary, Resend, OpenRouter"]]
  tele[["PostHog"]]
  redis[("Upstash and BullMQ")]
  worker[["Queue worker, other repo"]]
  db[("Postgres 17")]
  talent --> app
  sponsor --> app
  god --> app
  app --> privy
  app --> sol
  app --> saas
  app --> tele
  app --> redis
  redis --> worker
  app --> db
```

Checked details:

- Login is Privy only. `src/components/providers.tsx` mounts `PrivyProvider` with `loginMethods: ['email']`. The sign-in screen offers Continue with Email. A wrong code keeps the existing "Invalid code. Please try again." copy and shows a Resend control that calls Privy `sendCode` again, with a short client cooldown. A failed resend shows "Could not resend the code. Please try again." and stays retryable. [ADR-0006](../adr/0006-identity-with-privy-roles-in-sldtp.md). The separate X login is gone (cleanup PR 5, [ADR-0030](../adr/0030-payment-recording-in-our-database.md)).
- `src/lib/privy.ts` constructs `PrivyClient` at import, with `NEXT_PUBLIC_PRIVY_APP_ID`, `PRIVY_APP_SECRET`, and `PRIVY_VERIFICATION_KEY`.
- `src/lib/redis.ts` uses Upstash when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are both set. When neither is set, development, test, and preview log one warning and keep the cache and rate limits in memory ([ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md)). Staging and production throw if the pair is missing. When only one is set, import throws. When `REDIS_URL` is unset, `queueEmail.ts` calls `sendEmail` in the request with a 5 second abort. Live send runs only in production. When `AGENT_REDIS_URL` is unset, `queueAgent.ts` skips the job and logs one line.
- `src/app/api/dev-tool/dummy-submissions` is not in the tree. It was removed before this head.
- Server auth goes through `getPrivyToken` in `src/features/auth/utils/getPrivyToken.ts`, which calls `verifyAuthToken` and returns `user_id`.
- `vercel.json` sets `installCommand` to `pnpm install --frozen-lockfile`. `next.config.ts` rewrites `/docs-keep/*` to PostHog and `/cdn/*` to third-party hosts.
- There is no `middleware.ts`. `prisma/schema.prisma` has 42 models, `relationMode = "prisma"`, and no `prisma/migrations` directory.
- There is no test runner.
- Hackathon pages, the Superteam marketing pages (`/branding`, `/collaborate`, `/fast-track`, `/member-perks`, `/projects`), and `/api/hello` are not in this tree. `/earn/projects` stays. `/api/server-time` stays.
- OpenRouter is used for AI help when writing and reviewing tasks. Prompts carry task text only. The rules are in [ADR-0037](../adr/0037-ai-help.md).

## Planned

One Next.js app. Privy is the only third party that sees personal data ([ADR-0017](../adr/0017-privy-saas-identity-and-data-residency.md)). Lesson media is public and lives on a CDN ([ADR-0004](../adr/0004-hosting-on-prem-primary-cloud-standby-cdn.md)). Mail goes to an SMTP relay. OpenRouter provides AI help for task writing and review. Prompts carry task text only ([ADR-0037](../adr/0037-ai-help.md)). SMS, SSO, Matomo, and national job APIs are gaps. Each would be one module under `src/sldtp/` and its own ADR.

```mermaid
flowchart TB
  learner(["Learner or job seeker"])
  employer(["Employer"])
  hub(["Hub manager"])
  admin(["Platform admin"])
  sldtp["SLDTP<br>one Next.js app"]
  privy[["Privy<br>email one-time code"]]
  cdn[["CDN<br>public lesson media"]]
  smtp[["SMTP relay"]]
  openrouter[["OpenRouter<br>task text only"]]
  src[["Public source repo"]]
  learner --> sldtp
  employer --> sldtp
  hub --> sldtp
  admin --> sldtp
  learner --> privy
  employer --> privy
  hub --> privy
  admin --> privy
  learner --> cdn
  sldtp --> privy
  sldtp --> smtp
  sldtp --> openrouter
  sldtp -.-> src
```

Design rules for that beta:

1. One Next.js app, one Postgres 17 database, one Node process per site. Redis is optional in development, test, and preview ([ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md)). Staging and production require it. Without it on an optional slot, run one app container. Mail goes through Resend in production. Other environments capture and do not send. Staging persist of the body is [ADR-0046](../adr/0046-staging-mail-capture.md).
2. Pages Router for pages and API routes ([ADR-0014](../adr/0014-pages-router-only.md)).
3. Product code lives in `src/sldtp/`. Inherited code off the allowlist is deleted ([ADR-0007](../adr/0007-delete-not-flag-allowlist-strip.md)).
4. Opportunity and Application are new tables ([ADR-0010](../adr/0010-build-jobs-module-fresh.md)).
5. Scoring, completion, certificates, and matching run on the server.
6. A new package needs a reason a small file cannot meet.
7. The process is the Next.js standalone server in one container, behind a reverse proxy ([ADR-0024](../adr/0024-cloud-first-hosting-portable-docker.md)). Kubernetes is not used.
8. The current host is Vercel in `fra1`, with Postgres 17 in an EU region. A later self-hosted data centre uses the same image. Privy remains the identity service outside that database ([ADR-0017](../adr/0017-privy-saas-identity-and-data-residency.md)).

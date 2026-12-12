# Components

Checked against `develop` at `b6c208cf6`. **Planned** sections are the beta. The delete list and the allowlist are in [strip-map.md](../strip-map.md).

## Current

```mermaid
flowchart TB
  subgraph browser ["Browser"]
    ui["Pages Router UI<br>src/pages, 91 files"]
    prov["Providers<br>QueryClient and auth facade"]
    apiclient["src/lib/api.ts<br>axios plus Privy bearer on mount"]
    beacon["client error beacon<br>sendBeacon to /api/client-error"]
  end
  subgraph server ["Next.js server"]
    papi["Pages API<br>src/pages/api, 117 files"]
    aapi["App Router handlers<br>src/app/api, 70 files"]
    authz["getPrivyToken<br>then the auth wrappers"]
    prisma["src/prisma.ts<br>@prisma/adapter-pg"]
  end
  db[("Postgres 17<br>42 models, relationMode prisma")]
  ui --> prov
  ui --> apiclient
  ui --> beacon
  apiclient --> papi
  apiclient --> aapi
  beacon --> aapi
  papi --> authz
  aapi --> authz
  papi --> prisma
  aapi --> prisma
  prisma --> db
```

Counts are files on the head this section was checked against. Cleanup PR 3 removes the hackathon pages, the Superteam marketing pages (`/branding`, `/collaborate`, `/fast-track`, `/member-perks`, `/projects`), and `/api/hello`. `/earn/projects` stays. Cleanup PR 4 removes chapter and region pages, the activity feed, and submission likes. `/earn/regions/:slug` redirects to `/earn/opportunities/:slug`. The feed URLs 404. The 91 page files include `_app.tsx` and `_document.tsx`. The 70 App Router handlers are `route.ts` under `src/app/api`. Outside that folder, `src/app` also has `robots.txt/route.ts`, `.well-known/agent.json/route.ts`, `sitemap.ts`, and `healthz/route.ts`. None of those are pages.

Serwist configurator mode builds `public/sw.js` after `next build` ([ADR-0011](../adr/0011-offline-learning-service-worker.md), https://serwist.pages.dev/docs/next/config). The worker is not committed. It precaches `/offline.html` only. Navigation is network-only with that fallback. `next-pwa` is gone.

The home and default `og:image` public id is `og/og.png` (`DEFAULT_OG_IMAGE`). The inherited `st/og` ids are not in the asset store and 404.

Two routers means two request types. Pages routes use wrappers such as `withAuth`. App Router handlers use `getUserSession`. Both call `getPrivyToken`. The client auth facade (`src/features/auth/auth-facade.ts`) keeps Privy and the Solana kit off the signed-out first paint and off measured route total. It mounts Privy on sign-in intent, or after load when a returning session cookie or Privy storage key is present. `/earn/signin` waits for a Sign in tap before `login-lazy` or Privy. The tree is two hops from the facade (`privy-tree-lazy` then `privy-tree`). `getAccessToken` is imported only after that mount. `Header`, `AuthWrapper`, and the sponsor layout load `Login` through `login-lazy` (two hops). Wallet adapters wrap the payout section only. TipTap loads when the user opens an editor. The AI generate dialog is two hops from the sponsor layout. Public eager chunks must not contain those libraries ([ADR-0038](../adr/0038-weight-budget-and-load-on-intent.md)). First-view CSS is split the same way: `_app` loads theme and preflight; non-home pages load the public utility sheet through `PublicStyles`; `/` loads the home sheet; `Sponsor` and `ListingBuilder` load dashboard utilities ([ADR-0048](../adr/0048-css-per-route-split.md)).

Locks and rate limits go through `src/lib/redis.ts` ([ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md)). Both Upstash REST variables select Upstash. Neither variable selects the in-memory cache and fixed-window limiter in development, test, and preview. Staging and production throw if the pair is missing. The planned proxy `limit_req` stays in [ADR-0013](../adr/0013-no-queue-no-redis.md). `src/lib/server/log/` writes one JSON line per event. `src/proxy.ts` sets `x-request-id` ([ADR-0026](../adr/0026-json-logs-and-request-ids.md)), `Cache-Control` on `/api/*` ([ADR-0045](../adr/0045-api-cache-private-no-store.md)), a short enforced `Content-Security-Policy`, and the full policy as `Content-Security-Policy-Report-Only` ([ADR-0039](../adr/0039-csp-method.md)).

## Planned containers

[ADR-0014](../adr/0014-pages-router-only.md) leaves one router. Offline learning uses Serwist and an `idb-keyval` outbox ([ADR-0011](../adr/0011-offline-learning-service-worker.md)). The reverse proxy terminates TLS and applies `limit_req` ([ADR-0013](../adr/0013-no-queue-no-redis.md)). Auth and wallet JS load on intent behind an auth facade. The signed-out first load does not include Privy. PostHog starts after `window` `load` through `src/lib/analytics.ts` (`analytics-client-lazy` then `analytics-client`). Public routes do not eager-load gsap, `motion/react`, TipTap, or the AI SDK client. TipTap loads when the user opens an editor. The AI generate dialog loads from the sponsor shell on intent ([ADR-0038](../adr/0038-weight-budget-and-load-on-intent.md)).

```mermaid
flowchart LR
  subgraph device ["Learner device"]
    br["Browser<br>Pages Router, React Query, signed-out default"]
    sw["Serwist service worker<br>precache and lesson cache"]
    ob[("Outbox<br>idb-keyval")]
    br <--> sw
    br <--> ob
  end
  proxy["Reverse proxy<br>TLS and limit_req"]
  app["Next.js<br>pages and pages/api"]
  db[("Postgres 17<br>foreign keys on in PR 7")]
  files[("Private files")]
  media[("CDN, public media")]
  privy[["Privy"]]
  smtp[["SMTP"]]
  br --> proxy
  ob -.-> proxy
  proxy --> app
  app --> db
  app --> files
  app --> smtp
  app -.-> privy
  br -.-> privy
  sw --> media
```

## Planned modules

Everything we build lives in `src/sldtp/` ([ADR-0009](../adr/0009-src-sldtp-module-boundary.md)). Pages and API routes stay thin. Modules call each other through `index.ts`. `platform` imports no domain module. Env reading still lives in `src/lib/env.ts` until `platform` grows that behaviour ([ADR-0021](../adr/0021-app-env-helper.md)). The Privy client is created lazily, so `next build` does not need secrets.

The accepted module list and import rules are the [module map](module-map.md). `jobs` is not a module. The Earn job board stays in `src/features`. Reporting is `admin/reporting`. Notifications are `platform/notifications`.

```mermaid
flowchart TB
  pages["src/pages and src/pages/api"]
  subgraph sldtp ["src/sldtp"]
    auth["auth"]
    learn["learning"]
    hubs["hubs"]
    skills["skills"]
    admin["admin"]
    platform["platform"]
  end
  ui["src/components/ui"]
  pages --> auth
  pages --> learn
  pages --> hubs
  pages --> admin
  pages --> ui
  learn --> skills
  hubs --> learn
  hubs --> auth
  admin --> learn
  auth --> platform
  learn --> platform
  hubs --> platform
  admin --> platform
  skills --> platform
```

`auth` maps a Privy token to `User` and a role. `learning` owns courses, quizzes, sync, and certificates. `hubs` owns the roster, CSV import, and attendance. `platform` owns env, mail, audit, i18n, media URLs, and notifications. `admin` owns admin UI and reporting.

## Planned data access

[ADR-0028](../adr/0028-data-access-layer.md) puts every read and write behind `src/lib/server/data/`. Route handlers, pages, jobs, and scripts stop importing `src/prisma.ts`. `src/sldtp/platform` is a skeleton, so those functions stay in `src/lib/server/` until that module grows them. The current diagram above stays true until those pull requests merge.

```mermaid
flowchart LR
  pages["Pages and App Router handlers"]
  jobs["BullMQ producers and scripts"]
  data["src/lib/server/data"]
  client["src/prisma.ts"]
  db[("Database")]
  pages --> data
  jobs --> data
  data --> client
  client --> db
```

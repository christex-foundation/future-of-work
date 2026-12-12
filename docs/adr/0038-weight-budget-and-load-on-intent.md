<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0038: Weight budget and load on intent

- Status: Accepted
- Date: 2026-12-07
- Deciders: CTO (Exit Bar P1, P2, P3, D1)
- Relates to: [ADR-0014](0014-pages-router-only.md), [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md), [deployment](../architecture/deployment.md)

## Context and problem statement

Public and learner pages ship too much JavaScript on a first visit. Auth, wallet, animation, and editor libraries sit in `_app` and load before the page can be read. Later diet PRs need a measured baseline, and new routes must not skip the limit.

## Decision drivers

- CTO D1. "First load" is eager JavaScript, the files the HTML starts before the page is readable
- 200 KiB eager gzip (warn at 170 KiB) and 500 KiB total gzip (eager plus deferred) on every public and learner route
- Signed-out default. Auth and wallet code load on intent, behind an auth facade
- No new npm dependency for the check

## Considered options

1. Parse `next build` stdout "First Load JS" only
2. Gzip the files in `.next/build-manifest.json` (and per-route `client-build-manifest.json`) after `next build` (chosen)
3. Add webpack-bundle-analyzer or a similar package

Option 1 drifts when Next changes its table. Option 3 needs `deps-approved`. Option 2 matches what the browser downloads.

## Decision outcome

Option 2.

**Eager JS** for a Pages Router route is the unique `/_next/static/*.js` files from that route's built HTML `<script src>` tags (the files the document writes as script tags, including Default/Header `next/dynamic` chunks and nomodule polyfills). `link` modulepreload/prefetch hints are out. When the route has no prerendered HTML (`getServerSideProps`), the set is what Next writes into a live response: `pages[route]`, `pages["/_app"]`, `polyfillFiles`, `lowPriorityFiles`, `externalBrowserRuntimeFile`, Turbopack bootstrap `otherChunks`, the Header/Default loadable groups whose ids appear in prerendered Default HTML `__NEXT_DATA__.dynamicIds` and in that page's `react-loadable-manifest.json`, and a page-unique `next/dynamic` chunk when the page names exactly one extra file (Daybreak landing on `/`). `rootMainFiles` count only for App Router routes (entries in `app-build-manifest.json`), together with that route's `app-build-manifest.json` files. **Deferred JS** is further `.js` files those eager files name under `static/` except `lowPriorityFiles` (`_buildManifest.js` lists every route). Each file is gzipped once. The route total is eager plus deferred.

Limits live in `budgets.json`: `eagerBytes` 204800, `eagerWarnBytes` 174080, `totalBytes` 512000. Those numbers do not rise. A route with no key fails in `report` and in `enforce`, so a new page cannot skip the budget. `mode` is `enforce`.

Public-route eager chunks must not contain Privy, Solana kit, Solana wallet adapters, gsap, `motion/react`, tiptap, or `posthog-js`. `scripts/check-bundle-budget.mjs` scans the eager bytes for those strings. A forbidden hit fails in `report` and in `enforce`. Size over the global limit fails in `enforce` unless the route is on the named `exceptions` list. CI runs the check after one `next build` in the `bundle` job.

Auth and wallet code load on intent. The signed-out tree does not mount Privy or wallet adapters. An auth facade owns the dynamic import. Sign-in is the intent that loads that chunk.

### Load on intent (Exit Bar P1, P2)

`AuthFacadeProvider` is the owner. The first paint does not import `@privy-io/react-auth` or `@solana/kit`. Until the after-load session check, `ready` is false so a returning user does not flash as signed-out. After load with no session, the facade is signed-out (`ready: true`, `authenticated: false`). `requestAuth()` is the sign-in intent and mounts the Privy tree. A returning browser with a `privy-token` cookie, a `user-id-hint` cookie, or Privy's `privy:token` storage key mounts that tree after load, with no extra click. `/earn/signin` is a first-view budget route: it does not mount `login-lazy` or call `requestAuth()` until the user taps Sign in, and that tap shows a loading state immediately so a 400 kbps delay is not a blank page (Exit Bar P5, P2). Server-side session checks (`getPrivyToken`, `withAuth`, `getUserSession`) are unchanged. Solana wallet adapters mount only around the payout section, not the sponsor shell. The wallet drawer is two hops from `Header`, so wallet adapters stay out of listing-page total JS. `Header`, `AuthWrapper`, and the sponsor layout load `Login` through `login-lazy` (two hops), so the Login tree stays out of listing-page total JS. The Privy tree is two hops from `AuthFacadeProvider` (`import('./privy-tree-lazy')` then `loadPrivyTree()` which `import('./privy-tree')`), so Privy and the Solana kit stay out of every route's measured total.

Do not wrap `src/components/providers.tsx` in `next/dynamic` from `_app`. Keep a static `Providers` import. Do not list `@privy-io/react-auth` or `@privy-io/node` in `optimizePackageImports`: Vercel Turbopack hung at `Creating an optimized production build` (`BUILD_EXCEEDED_MAXIMUM_TIME`) when those barrels were optimized and only reached through that dynamic import. GitHub Actions compiles the same graph in about a minute with `NODE_OPTIONS=--max-old-space-size=4096`; the `build` script sets that heap so Vercel matches.

### Consequences

- Good: diet PRs 11 to 13 have numbers per route. A new public page without a `budgets.json` row fails CI. Forbidden packages in eager chunks fail CI. Size over 200 KiB eager or 500 KiB total fails CI unless the route is a named exception.
- Bad: named exceptions still miss P3. They are listed, capped, and can only shrink. They are not a raised budget.

### Confirmation

`node scripts/check-bundle-budget.mjs` after `next build` prints per-route eager and total gzip. Unit tests cover under budget, over budget in both modes, a forbidden module, a missing route, an exception under its cap, an exception over its cap, a stale exception, a forbidden hit on an excepted route, an unused exception, and that a Pages route's eager file set equals that route's HTML `<script src>` tags (fixture plus a real `next build` `/earn/signin` HTML when `.next` is present). A GSSP Default page's reconstructed set is asserted equal to live `<script src>` tags from `next start` `GET /earn/all` when `.next` is present. The `bundle` job is in the aggregate `ci` job.

### Amendment (Exit Bar P2)

PostHog, gsap, and public-route motion are no longer eager.

Callers keep `capture`, `identify`, `reset`, `getActiveMatchingSurveys`, `_isIdentified`, and `get_distinct_id` on the object exported from `src/lib/analytics.ts`. Calls before `window` `load` go on a queue. `src/instrumentation-client.ts` starts that queue. After `load`, `analytics.ts` loads `analytics-client-lazy`, which loads `analytics-client`, so `posthog-js` is two hops from eager and not in measured route total. Init options are unchanged. `_isIdentified` and `get_distinct_id` are not queued as PostHog calls. Until the client exists they reflect queued `identify` and `reset`, so `src/store/user.ts` still resets on logout.

gsap is removed. The ST image-load observer in `_app` no longer loads gsap. ST page chrome (header slide, stars, hero) was deleted from `src/styles/st-globals.css` because `ST_ROUTES` is only `/`; homepage rules live in `DaybreakLanding.module.css`. The `until-public-launch` gsap row is gone from `scripts/ci/license-exceptions.txt`.

Public listing, search, leaderboard, and home sidebar animations use CSS height and opacity instead of `motion/react`. Listing-builder and sponsor-dashboard still import `motion/react`. `ProUpgradeOverlay` stays behind `next/dynamic` on `Default`.

### Amendment (Exit Bar P2 TipTap, P3)

TipTap and the AI SDK client load on intent. They are not in `_app`. The listing submission drawer is two hops from `SubmissionActionButton`, the same pattern as the wallet drawer, so TipTap stays out of listing-page total JS. `FormFieldWrapper` two-hops `RichEditor` so pages that use the wrapper for plain fields do not pay TipTap in total. Listing-builder `DescriptionAndTemplate` and sponsor `Notes` load their editors with one `next/dynamic`. The AI generate dialog is two hops from `SponsorLayout`. `next.config.ts` `optimizePackageImports` does not list `@tiptap/*`, `ai`, or `lowlight`.

`budgets.json` `mode` is `enforce`. Global limits stay 204800 eager and 512000 total. A named `exceptions` array holds routes that still miss those limits after the diet: `route`, measured `eagerBytes`, measured `totalBytes`, and `reason`. Caps are the GitHub `bundle` job gzip rounded up to the next 1 KiB (`ceil(bytes / 1024) * 1024`). Two CI packs of the same JS graph drifted 1–4 bytes; making Turbopack byte-stable across runners is a larger change than this diet, so the 1 KiB ceiling is the packing rule. The check compares measured size to that cap with no extra slack. Global 200 KiB / 500 KiB are not rounded. The check fails if measured size exceeds the cap, if the route now meets the global budget (the row must go), or if the exception names a route the build does not emit. Caps and the list may only shrink. Forbidden modules still fail on excepted routes.

Do not raise `eagerBytes` or `totalBytes` to hide a miss. Take remaining named exceptions to the CTO.

### Amendment (Exit Bar P4, P5, P6, P7, P8, P13, P15)

Lab budgets run against staging. Gzip JS numbers in `budgets.json` stay as they are.

`scripts/staging-perf/budget.mjs` is the table. Playwright checks first-view critical bytes at 220 KiB, HTML 40 KiB, CSS 30 KiB, fonts 90 KiB woff2 only (P4), at most two request origins, the staging origin and Cloudinary (P5), warm listing navigation at 20 KiB excluding media (P8), document TTFB 800 ms and API p95 500 ms (P15). Lighthouse CI on Slow 4G checks LCP 2500 ms, CLS 0.1, TBT 300 ms, and server response 800 ms (P6, P15). Lighthouse CI on J26 checks LCP 5000 ms and TTI 8000 ms (P7). The GitHub Actions job `staging-perf` is the P13 gate. It runs after Tick completes successfully on `develop` (`workflow_run`); Tick is the one mechanism that confirms the deploy. `workflow_dispatch` input `impossible_budget` sets every numeric cap to 1 so a forced miss proves the gate.

Daybreak home preloads Fraunces roman and Hanken Grotesk only (`src/theme/fonts-st.ts`). Other self-hosted families stay available with `preload: false`. Fraunces italic is not a face; `font-synthesis: style` supplies the slant. Inter is not preloaded from `_app` (`src/theme/fonts.ts`) because that module is shared with `/`.

### Amendment (P-4 shared eager JS, 12 Dec 2026)

P1's 200 KiB eager JS per route is a hard cap. P4's 220 KB first-view budget includes that eager JS, so `/` and `/earn/signin` need about 100–110 KiB gzip eager. Measured on develop they are ~278 KiB eager.

That miss is not leftover app code in `_app`. After one `next build`, the top eager chunks on both routes are Next's dual React copies (compiled 19.3 in `rootMain` and app 19.2 in `pages["_app"]`), the leftover App Router RSC client, and the Pages Router runtime: about 200 KiB gzip before Daybreak, react-query, or the token list. 100–110 KiB is unreachable without a Next runtime share. 200 KiB is unreachable without deleting leftover `src/app` (ADR-0014) so `rootMain` stops shipping a second React plus RSC, or without Next packing one React for both routers.

Moving `Providers` / `TokenListProvider` off `_app` with `next/dynamic` or onto Default/earn pages does not break that floor. It also grows named-exception **total** caps on Header routes (`/earn/404`, `/earn/[sponsor]`, `/earn/blocked`, `/earn/t/[slug]`, and neighbours). Turbopack flattens Privy into those pages' one-hop graph when the auth facade shares a page chunk with Header's `next/dynamic` group. Exception totals cannot be raised. Two-hopping the Radix external-link dialog from `ExternalLinkDialogProvider` (still in `_app`) similarly blew listing-builder eager caps. Those moves are out until the dual-runtime floor is gone.

`_app` keeps a static `Providers` import. Do not wrap `providers.tsx` in `next/dynamic` from `_app`. Cap raises, waivers, and new exceptions are out.

### Amendment (P-4 leftover App Router files, 12 Dec 2026)

There were no App Router `page.tsx`, `layout.tsx`, or `'use client'` files left. `sitemap.ts`, `robots.txt/route.ts`, `healthz/route.ts`, and `.well-known/agent.json/route.ts` moved to Pages Router API routes. Public URLs stay `/sitemap.xml`, `/robots.txt`, `/healthz`, and `/.well-known/agent.json` via rewrites. `src/app/api` handlers stay. `react` / `react-dom` stay 19.2.4. The Radix dialog stays a static `_app` import.

Measured eager JS gzip: `/` and `/earn/signin` were 278 KiB before this move. After numbers land in the bundle job on this PR. Cap raises, waivers, and new exceptions are out.

### Amendment (/earn/all first-view JS, 12 Dec 2026)

`/earn/all` statically imports the Daybreak board (`DaybreakAllListings`: masthead, filters, mosaic grid) instead of `ListingsSection`. `next/dynamic` on this Default page flattened Header's async group into the one-hop graph and grew `/earn/all` and `/earn/skill/[slug]` totals past their named exceptions, the same failure as moving `Providers` off `_app`. That move is out until the dual-runtime floor is gone. The page module keeps Meta, canonical, `HomepagePop`, and the Default shell. The board SSRs the "own cover" heading and filter controls. Cap raises, waivers, and new exceptions are out.

### Amendment (Pages eager JS from HTML script tags, 12 Dec 2026)

CTO ruling (12 Dec): a Pages route counts exactly the scripts its built HTML loads. `pages[route]` plus `pages["/_app"]` plus module polyfills leaves out Default/Header `next/dynamic` chunks (Login, WalletDrawer, Footer, and neighbours) that appear as `<script src>` tags and download on first view. Staging measured `/earn/signin` at 196.3 KiB eager gzip and `/` at 196.8 KiB.

The checker derives each Pages route's eager set from that route's prerendered HTML `<script src>` tags under `.next/server/pages/` (nomodule polyfills included; `link` modulepreload/prefetch hints out). For `getServerSideProps` routes with no HTML file, it includes exactly what Next writes into a live response: manifest page files, `polyfillFiles`, `lowPriorityFiles`, Turbopack bootstrap `otherChunks`, Header/Default `react-loadable-manifest` groups whose ids a prerendered Default page lists in `__NEXT_DATA__.dynamicIds`, and a page-unique `next/dynamic` chunk when the page names exactly one extra file. `rootMainFiles` count only for App Router routes. The `[AC:#119/P1]` test asserts equality against a fixture, against a real `next build` `/earn/signin` HTML when `.next` is present, and against live `/earn/all` `<script src>` tags from `next start` when `.next` is present. Caps and the 1 KiB jitter tolerance stay 200 KiB eager / 500 KiB total / 1024 B.

<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0045: Serwist configurator mode for the R0 offline shell

- Status: Accepted
- Date: 2026-12-08
- Deciders: Exit Bar P14, OFL-01a, OFL-01b
- Relates to: [ADR-0011](0011-offline-learning-service-worker.md), [ADR-0014](0014-pages-router-only.md)
- Does not edit ADR-0011's decision. This is the R0 implementation slice.

## Context and problem statement

`next-pwa` 5.6 is a webpack plugin last published in 2022. Next 16 builds with Turbopack. `next-pwa` emits no `/sw.js`. P14, OFL-01a, and OFL-01b need a working Serwist worker at `/sw.js`.

## Decision drivers

- Turbopack production build without a webpack fallback
- Pages Router only (ADR-0014)
- Precache an app shell of 300 KiB gzip or less
- Never cache `/api/*` or authenticated pages
- A new worker must not take over open tabs

## Considered options

1. **`@serwist/next` configurator mode plus `serwist build` after `next build` (chosen).** Documented for Turbopack. Writes `public/sw.js`.
2. `withSerwist` webpack plugin. Needs `next build --webpack`. Next 16 fails a Turbopack production build when a `webpack` key is present.
3. `@serwist/turbopack` App Router route handler at `/serwist/sw.js`. The acceptance tests fetch `/sw.js`. ADR-0014 keeps Pages Router.

## Decision outcome

Option 1.

- Packages: `serwist`, `@serwist/next`, `@serwist/cli`, `esbuild`, `idb-keyval`. `next-pwa` is removed. The CLI is invoked as `serwist build serwist.config.mjs` because this repo is not `"type": "module"`.
- Precache is `/offline.html` only. `globPatterns` is empty. `precachePrerendered` is false.
- Runtime caching is network-only for navigations, then the offline fallback. `cacheVerdict` refuses non-GET, cross-origin, Set-Cookie, non-200, `/api/*`, `Cache-Control: private|no-store`, and any path that is not the shell.
- `skipWaiting` and `clientsClaim` are false.
- `/sw.js` is `Cache-Control: no-cache`.
- Registration is `public/register-sw.js` from `_document` in production.

## Consequences

- Good: Turbopack `next build` still works. API responses stay uncached.
- Bad: CI, Docker, and Vercel must run `serwist build` after `next build`.

## Confirmation

`scripts/check-bundle-budget.mjs` fails if `public/sw.js` is missing, omits `/offline.html`, or the gzip of the worker plus precache files is over 307200. Unit tests titled `[AC:P14]` cover the cache verdict. Playwright OFL-01a and OFL-01b fetch `/sw.js` and reload home offline.

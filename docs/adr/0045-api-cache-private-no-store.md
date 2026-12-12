<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0045: API responses default to private, no-store

- Status: Accepted
- Date: 2026-12-08
- Deciders: CTO (shared security framework, Exit Bar P12)
- Amends: [ADR-0024](0024-cloud-first-hosting-portable-docker.md)

## Context and problem statement

`vercel.json` listed `private, no-store` on some API prefixes. Routes that were not on that list, including `GET /api/server-time`, sent Next.js or Vercel's default `Cache-Control: public`. A shared cache could store one user's JSON and serve it to another user.

Public HTML, hashed static files, and `/healthz` already had cache classes. Those stay.

## Decision drivers

- Set the default once, not per route
- Cover Pages and App Router, including handlers that set their own headers
- Keep a tiny allowlist of user-agnostic public responses
- Do not change public HTML (`s-maxage=60`) or personal HTML (`private, no-store`). Talent profile HTML (`/earn/t/[slug]` and `/earn/t/[slug]/pro`) is personal: it is off `PUBLIC_HTML_CACHE_PATHS` and uses `setPersonalCacheControl`, so a new proof of work is not CDN-cached.

## Considered options

1. Wrap every handler in a helper. Misses a route that forgets the wrap.
2. Proxy only. Next.js can overwrite middleware `Cache-Control` with its default `public`.
3. `vercel.json` `/api/:path*` plus `src/proxy.ts` calling one allowlist in `src/lib/cache-control.ts` (chosen)

## Decision outcome

Option 3.

- The default is `Cache-Control: private, no-store` on every `/api/*` path.
- `vercel.json` source `/api/:path*` holds that default. `next.config.ts` `headers()` copies it outside development. `src/proxy.ts` sets the same value from `applyApiCacheControl`.
- `PUBLIC_API_CACHE_PREFIXES` in `src/lib/cache-control.ts` is the allowlist. Today that is `/api/dynamic-og` (OG image generators, query-param in, image out, no session) and `/api/token-icon` (raster proxy keyed by URL, same bytes for every caller). Each prefix has a comment that says why shared cache is safe. Matching `vercel.json` rules come after `/api/:path*` so the last matching source wins.
- `scripts/check-cache-headers.mjs` requires the catch-all to be `private, no-store` when the allowlist exists, and fails if an API handler sets `public` off the allowlist.

Sitemap XML, `/_next/static`, and public HTML are not `/api` and keep their existing classes.

### Consequences

- Good: a new API route is private to shared caches unless someone adds it to the allowlist and the header checker.
- Bad: homepage aggregate JSON is no longer CDN-cached for a day. That is an explicit trade for the default.

### Confirmation

`tests/unit/api-cache-control.test.ts` titles include `[AC:P12]`. The acceptance test on PR 243 fetches `/api/server-time` and rejects `\bpublic\b` on `Cache-Control`.

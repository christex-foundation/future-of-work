<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0048: CSS per route (Tailwind split)

- Status: Accepted
- Date: 2026-12-12
- Deciders: CTO (Exit Bar P4 CSS 30 KB), SLDTP tech lead
- Relates to: [ADR-0038](0038-weight-budget-and-load-on-intent.md), [ADR-0014](0014-pages-router-only.md), [components](../architecture/components.md)

## Context and problem statement

P4 caps first-view CSS at 30 KB gzip on home, `/earn/all`, listing, and signin (CTO target ~25 KB). After ADR-0038's ST/Daybreak diet, shared CSS was still ~41 KB gzip on every route (Tailwind utilities ~38 KB plus leftover Daybreak chrome). Pages Router only allows unhashed global CSS from `_app`, so a second Tailwind sheet cannot be a plain `.css` import on dashboard routes.

## Decision drivers

- Hit 30 KB gzip on the four budget routes without raising the cap
- Same pixels on those routes; no redesign and no new dependency
- Do not wrap `/admin/users` in the shared Default layout
- KISS: prefer a route split over deleting utilities that public pages still use

## Considered options

1. **Tailwind split** (chosen). Lean first-load sheet in `_app`. Public, home, and dashboard/builder utility sheets as CSS modules imported only on those trees. A PostCSS plugin wraps generated selectors in `:global()` so class names stay unhashed.
2. **Utility diet only.** Keep one `_app` Tailwind sheet and delete unused rules. Measurement: dropping plugins and dead custom CSS saved ~3 KB gzip. Public pages alone still compiled to ~26–38 KB of utilities. Home would still pay Daybreak's module on top of that shared sheet and miss 30 KB.
3. **Raise the CSS cap.** Forbidden.

Option 2 cannot put all four routes under 30 KB. Option 1 does, because home does not render `PublicStyles` (Daybreak skips that branch).

## Decision outcome

Option 1.

| Sheet | Loaded from | Contains |
| --- | --- | --- |
| `src/styles/globals.css` | `_app` | Theme, preflight, `_app` utilities, Sonner toast chrome |
| `src/styles/tokens.css` | imported / `@import … reference` | `@theme` and `:root` tokens |
| `src/styles/public.module.css` | `PublicStyles` via `next/dynamic` in `_app` (non-home) | Public Tailwind utilities + tw-animate |
| `src/styles/home.module.css` | `src/pages/index.tsx` | Homepage Tailwind utilities |
| `src/styles/app.module.css` | `Sponsor` layout and `ListingBuilder` | Dashboard, builder, wallet, editor utilities |
| `src/styles/st-globals.module.css` | `DaybreakBountyCard`, `DaybreakTicker` | Bounty cards and ticker marquee |

`scripts/css-modules-as-global.cjs` runs after `@tailwindcss/postcss` and wraps selectors in the four `*.module.css` route sheets. Layers are flattened first: Turbopack cannot parse `:global()` inside `@layer`. `DaybreakLanding.module.css` is unchanged (hashed layout classes). `Providers` stays a static `_app` import ([ADR-0038](0038-weight-budget-and-load-on-intent.md)).

Public `@source` is the first-view graph of the four budget routes plus shared chrome (navbar, listings, auth, talent avatars, comments, social). It does not scan listing-builder, sponsor-dashboard, wallet, TipTap, or `src/features/stfun`.

`/admin/users` stays a bare page. It renders `PublicStyles` with every non-home tree and does not mount Default.

Dead global rules with no TS/TSX references (`banner-wrapper`, `dossier-form`) are deleted, not moved.

## Consequences

- Good: home no longer downloads earn/dashboard utilities. Dashboard utilities no longer sit in first-view CSS for the budget routes.
- Bad: a new public page with one-off classes must be added to `public.module.css` `@source`, or those classes will be missing. A new dashboard entry that is not `Sponsor` or `ListingBuilder` must import `app.module.css`.
- Follow-up: if P4 still misses after a staging Playwright run, take the per-route gzip numbers to the CTO. Do not raise the cap.

## Confirmation

`next build` CSS gzip on the four budget routes (unique `.css` in `build-manifest.json` for `_app` + the page, plus CSS that SSR `next/dynamic` actually renders on that route). P4 Playwright on staging remains the pass check. This ADR does not change `budgets.json` or `scripts/check-bundle-budget.mjs`.

| Route | Before (PR #347) | After |
| --- | --- | --- |
| `/` | ~46 KB | ~12 KB |
| `/earn/all` | ~46 KB | ~27 KB |
| `/earn/listing/[slug]` | ~46 KB | ~27 KB |
| `/earn/signin` | ~41 KB | ~25 KB |

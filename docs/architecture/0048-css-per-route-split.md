<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0048: CSS per route (Tailwind split)

Canonical copy: [docs/adr/0048-css-per-route-split.md](../adr/0048-css-per-route-split.md).

- Status: Accepted
- Date: 2026-12-12

First-view CSS is split so the four P4 budget routes stay under 30 KB gzip: a lean `_app` base sheet, a public utility module loaded from `_app` via `next/dynamic` on non-home pages, a home utility module on `/`, and a dashboard/builder module on `Sponsor` / `ListingBuilder`. Pages Router forbids unhashed global CSS outside `_app`, so the route sheets are CSS modules with `:global()` wrappers. Do not put `/admin/users` back on Default. Do not raise the CSS cap.

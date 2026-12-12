<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0049: One first-view byte counter

- Status: Accepted
- Date: 2026-12-12
- Deciders: CTO (Option A, first-view bytes), SLDTP tech lead
- Relates to: [ADR-0038](0038-weight-budget-and-load-on-intent.md), [ADR-0048](0048-css-per-route-split.md), [ADR-0014](0014-pages-router-only.md), [deployment](../architecture/deployment.md)
- Supersedes: the CI-only gzip-of-HTML-`<script src>` count in ADR-0038. Load-on-intent, forbidden modules, and the Serwist precache cap in ADR-0038 still apply.

## Context and problem statement

CI and acceptance both claimed to gate "first-view bytes" (Exit Bar P4) but counted different things. CI gzip'd the JS files named by HTML script tags after `next build`. Acceptance used Playwright CDP `encodedDataLength` at 400 kbps / 300 ms, for 750 ms after `load`, across HTML, JS, CSS, fonts, and images. A `next/dynamic` chunk with `ssr: false` is invisible to the CI count and still lands in acceptance. Diet PRs could pass the bundle job and fail P4.

## Decision drivers

- One mechanism per job, and the same mechanism in both jobs
- P4 total 225,280 B (220 × 1024). HTML ≤ 40 KiB, CSS ≤ 30 KiB, fonts ≤ 90 KiB. No JS cap on P4
- A ratchet on CI totals is not a waiver: acceptance P4 stays 225,280
- Do not raise a cap. Do not add a route exception when a non-ratchet route misses

## Considered options

1. **One Playwright counter** (chosen). A shared module measures first-view transferred bytes. CI runs it against `next build` + `next start`. Acceptance calls the same function. The gzip-of-script-tags checker is deleted.
2. Keep two counters and document the gap. Rejected: the gap is what let lazy-load "fixes" pass CI.
3. Teach CI to gzip every first-view asset from the HTML. Rejected: still not on-wire, still misses on-mount downloads.

## Decision outcome

Option 1.

`scripts/perf/first-view-bytes.ts` is the counter. `categorizeResource` is exclusive (one bucket per resource). `countedTotal` is HTML + JS + CSS + font + image. `evaluateP4` applies the four P4 ceilings and does not cap JS.

`scripts/check-bundle-budget.mjs` launches that counter. `budgets.json` `totalBytes` is 225,280 for every listed route. The only exceptions are four CI ratchet totals, each with owner `Tech Lead - FoW` and `targetBytes` 225,280:

| Route | CI ratchet (bytes) |
| --- | ---: |
| `/` | 308,893 |
| `/earn/signin` | 303,089 |
| `/earn/all` | 761,697 |
| `/earn/listing/[slug]` | 750,089 |

Each ratchet is `max` of five production runs plus `(max-min)`. The four ratchets have no extra 1,024 B jitter; that slack stays only on the global 225,280 cap. HTML / CSS / font ceilings are enforced in acceptance P4, not by raising those numbers in CI. `/learn` stays in `routes` as optional until FEATURE_LEARN ships; a 404 is skipped, not excepted.

Public first-view JS still must not contain the ADR-0038 forbidden module strings. Precache gzip still fails over 300 KiB.

### Consequences

- Good: CI and acceptance argue about the same bytes. A deferral that only helps gzip-of-script-tags cannot pass the bundle job.
- Bad: the bundle job needs a production server, Playwright Chromium, and a seeded database so `/` and the listing route are real pages. Dual Next runtimes still dominate `/` and `/earn/signin`; that is a later cut, not a cap raise.

### Confirmation

The `bundle` job runs `node scripts/check-bundle-budget.mjs` after `next build`. Unit tests cover `categorizeResource`, `evaluateP4`, `countedTotal`, and ratchet lookup. Acceptance `captureFirstView` calls the shared module and does not keep a second CDP counter.

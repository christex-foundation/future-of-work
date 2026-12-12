<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0049: One first-view byte counter

Canonical copy: [docs/adr/0049-one-first-view-byte-counter.md](../adr/0049-one-first-view-byte-counter.md).

- Status: Accepted
- Date: 2026-12-12

CI and acceptance use one Playwright first-view transferred-bytes counter (`scripts/perf/first-view-bytes.ts`). P4 is 225,280 B total, HTML 40 KiB, CSS 30 KiB, fonts 90 KiB, no JS cap. Four CI ratchet totals on `/`, `/earn/signin`, `/earn/all`, and `/earn/listing/[slug]` are `max` of five runs plus `(max-min)`, with no extra 1,024 B jitter. They are not waivers: acceptance P4 stays 225,280. The old gzip-of-HTML-script-tags checker is gone. Do not raise a cap.

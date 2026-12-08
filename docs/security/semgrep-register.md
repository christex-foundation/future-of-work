<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Semgrep findings register

Generated. Do not edit by hand. Owner is the role **FoW tech lead**. Expiry is the R1 release review date.

Regenerate (ruleset pin `9bb29859a9526f8e668b8810b86b4fe60b69a438`, Semgrep CE packs + `semgrep.yml`):

```bash
semgrep scan \
  --config p/javascript --config p/typescript --config p/react \
  --config p/nextjs --config p/nodejs --config p/secrets \
  --config /path/to/engineering-standards/semgrep.yml \
  --severity ERROR --severity WARNING --metrics=off \
  --exclude .christex-standards --json --output /tmp/semgrep.json .
node scripts/security/semgrep-register.mjs --json /tmp/semgrep.json --expiry 2027-02-28 --write
```

Or `node scripts/security/semgrep-register.mjs --scan --expiry 2027-02-28 --write` when `CHRISTEX_STANDARDS` or `.christex-standards/semgrep.yml` is present.

Inline `nosemgrep` is only for confirmed false positives (rule id and reason on the same line). Remaining `no-db-in-routes` rows are ADR-0028 debt, not accepted High findings. Listing publish/update `request.json` rows are open Low until a handler-edge schema exists.

## Counts

| Status | Count |
| --- | ---: |
| false-positive | 41 |
| debt | 108 |
| open | 2 |

| Severity | Count |
| --- | ---: |
| High | 149 |
| Low | 2 |

| Rule | Status | Count |
| --- | --- | ---: |
| `rule1.deny-by-default` | false-positive | 38 |
| `rule1.no-db-in-routes` | debt | 108 |
| `rule6.raw-json-unparsed` | false-positive | 3 |
| `rule6.raw-json-unparsed` | open | 2 |

## Register

| Rule | Path | Severity | Status | Reason | Owner | Expiry |
| --- | --- | --- | --- | --- | --- | --- |
| `christex.scs.rule1.deny-by-default` | `src/app/api/homepage/sponsor-stage/route.ts:329` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/image/delete/route.ts:29` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/image/sign/route.ts:21` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/listings/bookmark/toggle/route.ts:16` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/og/update/route.ts:123` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/spam-dispute/route.ts:21` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/description/route.ts:19` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/questions/route.ts:23` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/rewards/route.ts:64` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/skills/route.ts:33` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/title/route.ts:39` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/token/route.ts:27` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/announce/route.ts:30` | High | false-positive | getSponsorSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/delete/route.ts:12` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts:35` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/scout/invite/[userId]/route.ts:13` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts:119` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/total-payments-made/route.ts:16` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/unpublish/route.ts:14` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts:18` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/check-slug/route.ts:13` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/draft/route.ts:101` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/email-estimate/route.ts:16` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/featured-posts/route.ts:10` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts:46` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/submissions/ai/unreviewed/route.ts:18` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/templates/[slug]/route.ts:13` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/sponsor-dashboard/templates/route.ts:45` | High | false-positive | validateSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user-sponsors/route.ts:10` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/complete-profile/route.ts:82` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/credit/balance/route.ts:9` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/credit/history/route.ts:10` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/pro/upgrade/route.ts:11` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/route.ts:11` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/user/stats/route.ts:10` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/wallet/activity/route.ts:17` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/wallet/assets/route.ts:17` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.deny-by-default` | `src/app/api/wallet/create-signed-transaction/route.ts:199` | High | false-positive | getUserSession gates this route | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/homepage/recent-earners/route.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/homepage/sponsor-count/route.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/homepage/sponsor-stage/route.ts:7` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/homepage/stats/route.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/homepage/user-count/route.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/image/delete/route.ts:14` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/image/sign/route.ts:13` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/listings/bookmark/status/route.ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/listings/bookmark/toggle/route.ts:7` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/listings/count/route.ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/listings/route.ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/og/update/route.ts:11` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/pro/perks/route.ts:7` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/spam-dispute/route.ts:7` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/announce/route.ts:12` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/delete/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/invite/[userId]/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts:11` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts:12` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/total-payments-made/route.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/unpublish/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/draft/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/featured-posts/route.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts:7` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/submissions/ai/unreviewed/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/templates/[slug]/route.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/templates/route.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user-sponsors/route.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user/complete-profile/route.ts:8` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user/credit/history/route.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user/pro/upgrade/route.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user/route.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/user/stats/route.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/wallet/activity/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/wallet/assets/route.ts:6` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/app/api/wallet/create-signed-transaction/route.ts:41` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/agents/claim.ts:9` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/agents/index.ts:10` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/agents/listings/details/[slug].ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/agents/listings/live.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/agents/status.ts:3` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/comment/[id]/delete.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/comment/[id]/pin.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/comment/create.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/email/manual/welcome-sponsor.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/email/manual/welcome-talent.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/email/unsubscribe.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/email/webhook/index.ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/related.ts:16` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/related.ts:9` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/submission-count.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/winners.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/bookmarks.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/category-earnings.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/details/[slug].ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/latest-active-slug.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/live-opportunities.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/live.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/listings/submissions/[slug].ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/pow/create.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/pow/edit.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/pow/get.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/search/[query].ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/search/[query].ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/[slug]/listing.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/[slug]/submissions.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/index.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/is-create-allowed.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/verify-external-payment.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/local-talent/export.ts:8` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/local-talent/index.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/index.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/invite-verify.ts:7` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/invite.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/remove.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/update-role.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/add-payment.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/export.ts:6` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/reject.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/toggle-winner.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/update-label.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/update-notes.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsor/verification.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/check-name.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/check-slug.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/create.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/edit.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/index.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/list.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/stats.ts:4` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/update-entity-name.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/sponsors/usersponsor-details.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/submission/check.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/submission/create.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/submission/get.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/submission/update.ts:5` | High | debt | ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/create.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/edit.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/pfps.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/referral/verify.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/resolve-privy-dids.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/search.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/update-email-settings.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/update-survey.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/update.ts:5` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule1.no-db-in-routes` | `src/pages/api/user/username.ts:4` | High | debt | Move-first when the data layer lands. ADR-0028: move queries to src/lib/server/data | FoW tech lead | 2027-02-28 |
| `christex.scs.rule6.raw-json-unparsed` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts:65` | Low | open | Listing form body is validated downstream by validateListing; schema at the handler edge is too large for this PR | FoW tech lead | 2027-02-28 |
| `christex.scs.rule6.raw-json-unparsed` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts:41` | Low | open | Listing form body is validated downstream by validateListing; schema at the handler edge is too large for this PR | FoW tech lead | 2027-02-28 |
| `christex.scs.rule6.raw-json-unparsed` | `src/app/api/wallet/price/route.ts:94` | High | false-positive | remote response.json, not request.json | FoW tech lead | 2027-02-28 |
| `christex.scs.rule6.raw-json-unparsed` | `src/pages/api/location.ts:49` | High | false-positive | remote response.json, not request.json | FoW tech lead | 2027-02-28 |
| `christex.scs.rule6.raw-json-unparsed` | `src/pages/api/tokens/index.ts:30` | High | false-positive | remote response.json, not request.json | FoW tech lead | 2027-02-28 |

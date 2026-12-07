<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Semgrep full-tree baseline (push scans)

The Christex ruleset (`engineering-standards` pin `400eff2211ea077a316b0556937503e48536f198`) runs Semgrep CE 1.188.0 on every `develop` push **without** `--baseline-commit`. Pull-request runs set `SEMGREP_BASELINE` from `github.event.pull_request.base.sha` and only fail on new findings. Push runs scan the whole tree.

## Exception mechanism

The pinned reusable workflow supports:

- inline `// nosemgrep: <rule-id> -- <reason>` (default `--enable-nosem`; the workflow does not pass `--disable-nosem`)
- `.semgrepignore` for fixtures/vendor/generated, **not** application source
- `extra-config` to **add** rules, not suppress them
- `--baseline-commit` only when `SEMGREP_BASELINE` is set (PR events)

There is no recorded-exceptions file and no Semgrep baseline file at this pin. Exceptions for remaining findings are inline `nosemgrep` comments. This table is the human index.

Push-path command (no `--baseline-commit`):

```bash
semgrep scan \
  --config p/javascript --config p/typescript --config p/react \
  --config p/nextjs --config p/nodejs --config p/secrets \
  --config /path/to/engineering-standards/semgrep.yml \
  --severity ERROR --severity WARNING --metrics=off \
  --exclude .christex-standards --error .
```

## Counts

Local scan of `develop` at `581cae445` (Semgrep 1.188.0, same packs + Christex `semgrep.yml`): **177** ERROR/WARNING findings. The failing push run on an earlier `develop` head reported **181**; two of those extras were `script-src-unsafe` in `src/lib/security-headers.ts` (CSP builder / [ADR-0039](../adr/0039-csp-method.md); excluded from this PR). This tree no longer emits `script-src-unsafe`.

| Category | Count | What we did |
| --- | ---: | --- |
| (a) true positive, small fix | 22 | Public-route list + three zod parses |
| (a) excluded (other PR) | 2 | `script-src-unsafe` in security-headers / CSP builder |
| (b) true positive, design change | 113 | `nosemgrep` until ADR-0028 / safe-fetch / schema-at-boundary |
| (c) false positive | 42 | `nosemgrep`; helper-name mismatch or `response.json()` |
| Remaining on this head after (a) | 155 | All recorded with `nosemgrep` |
| Push scan after exceptions | 0 | Required for `ruleset / Semgrep SAST` |

(b) breakdown: 108 `rule1.no-db-in-routes`, 2 `rule2.fetch-non-literal`, 3 `rule6.raw-json-unparsed` on `request.json()`. (c) breakdown: 39 `rule1.deny-by-default` (handlers already call `getUserSession` / `validateSession`; the rule looks for `requireAuth` / `withAuth` / `getAuthContext` from `lib/server/auth`, which this repo does not have), 3 `rule6.raw-json-unparsed` on `response.json()`.

## (a) Fixed in this PR

| Cat | Rule | File | Line | Reason | Fix by |
| --- | --- | --- | --- | --- | --- |
| a | `rule1.deny-by-default` | `src/app/.well-known/agent.json/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/category/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/listing/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/pro-talent/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/pro-x/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/skill/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/sponsor/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/talent/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/dynamic-og/winners/route.tsx` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/homepage/recent-earners/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/homepage/sponsor-count/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/homepage/stats/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/homepage/user-count/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/listings/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/og/get/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/server-time/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/api/wallet/price/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/healthz/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule1.deny-by-default` | `src/app/robots.txt/route.ts` | fixed | public route; added PUBLIC_ROUTES import + path guard | done |
| a | `rule6.raw-search-params` | `src/app/api/listings/bookmark/status/route.ts` | fixed | BookmarkStatusQuerySchema.safeParse on listingId | done |
| a | `rule6.raw-json-unparsed` | `src/app/api/listings/bookmark/toggle/route.ts` | fixed | BookmarkToggleSchema.safeParse on request.json() | done |
| a | `rule6.raw-json-unparsed` | `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts` | fixed | CommitReviewedSchema.safeParse on request.json() | done |

## (a) Handled elsewhere (do not fix here)

| Cat | Rule | File | Line | Reason | Fix by |
| --- | --- | --- | --- | --- | --- |
| a-other-pr | `rule3.script-src-unsafe` | `src/lib/security-headers.ts` | excluded | unsafe-inline / unsafe-eval in script-src; ADR-0039 CSP builder | other PR / ADR-0039 |

## Recorded exceptions (generated from `nosemgrep` comments)

| Cat | Rule | File | Line | Reason | Fix by |
| --- | --- | --- | --- | --- | --- |
| b | `rule1.no-db-in-routes` | `src/app/api/homepage/recent-earners/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/homepage/sponsor-count/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/homepage/sponsor-stage/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/homepage/sponsor-stage/route.ts` | 330 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/homepage/stats/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/homepage/user-count/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/image/delete/route.ts` | 14 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/image/delete/route.ts` | 30 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/image/sign/route.ts` | 13 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/image/sign/route.ts` | 22 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/listings/bookmark/status/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/listings/bookmark/status/route.ts` | 17 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/listings/bookmark/toggle/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/listings/bookmark/toggle/route.ts` | 17 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/listings/count/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/listings/route.ts` | 8 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/og/update/route.ts` | 10 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/og/update/route.ts` | 104 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule6.raw-json-unparsed` | `src/app/api/og/update/route.ts` | 125 | body validated downstream; Rule 6 schema later | zod (or listing schema) at the request.json boundary |
| b | `rule1.no-db-in-routes` | `src/app/api/pro/perks/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/spam-dispute/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/spam-dispute/route.ts` | 22 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/description/route.ts` | 19 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/questions/route.ts` | 23 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/rewards/route.ts` | 64 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/skills/route.ts` | 33 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/title/route.ts` | 39 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/ai-generate/token/route.ts` | 27 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/announce/route.ts` | 12 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/announce/route.ts` | 31 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/delete/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/delete/route.ts` | 13 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts` | 36 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule6.raw-json-unparsed` | `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts` | 67 | body validated downstream; Rule 6 schema later | zod (or listing schema) at the request.json boundary |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/invite/[userId]/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/scout/invite/[userId]/route.ts` | 14 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` | 11 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` | 13 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` | 121 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/total-payments-made/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/total-payments-made/route.ts` | 17 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/unpublish/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/unpublish/route.ts` | 15 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts` | 19 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule6.raw-json-unparsed` | `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts` | 43 | body validated downstream; Rule 6 schema later | zod (or listing schema) at the request.json boundary |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/check-slug/route.ts` | 13 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/draft/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/draft/route.ts` | 102 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/email-estimate/route.ts` | 16 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/listing/featured-posts/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/listing/featured-posts/route.ts` | 11 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts` | 47 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/submissions/ai/unreviewed/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/submissions/ai/unreviewed/route.ts` | 19 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/templates/[slug]/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/templates/[slug]/route.ts` | 14 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/sponsor-dashboard/templates/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/sponsor-dashboard/templates/route.ts` | 46 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user/complete-profile/route.ts` | 8 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user/complete-profile/route.ts` | 83 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| c | `rule1.deny-by-default` | `src/app/api/user/credit/balance/route.ts` | 9 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user/credit/history/route.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user/credit/history/route.ts` | 11 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user/pro/upgrade/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user/pro/upgrade/route.ts` | 11 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user/route.ts` | 12 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user/stats/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user/stats/route.ts` | 11 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/user-sponsors/route.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/user-sponsors/route.ts` | 11 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/wallet/activity/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/wallet/activity/route.ts` | 18 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/wallet/assets/route.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/wallet/assets/route.ts` | 18 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule1.no-db-in-routes` | `src/app/api/wallet/create-signed-transaction/route.ts` | 41 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule1.deny-by-default` | `src/app/api/wallet/create-signed-transaction/route.ts` | 200 | session via getUserSession/validateSession; requireAuth later | n/a (recognize getUserSession/validateSession or add lib/server/auth) |
| b | `rule2.fetch-non-literal` | `src/app/api/wallet/price/route.ts` | 55 | safe-fetch helper planned | src/lib/server/safe-fetch (planned helper) |
| c | `rule6.raw-json-unparsed` | `src/app/api/wallet/price/route.ts` | 65 | matches response.json not request.json | n/a (rule should not match response.json) |
| b | `rule1.no-db-in-routes` | `src/pages/api/agents/claim.ts` | 9 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/agents/index.ts` | 10 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/agents/listings/details/[slug].ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/agents/listings/live.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/agents/status.ts` | 3 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/comment/[id]/delete.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/comment/[id]/pin.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/comment/create.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/email/manual/welcome-sponsor.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/email/manual/welcome-talent.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/email/unsubscribe.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/email/webhook/index.ts` | 8 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/related.ts` | 14 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/related.ts` | 17 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/submission-count.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/[listingId]/winners.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/bookmarks.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/category-earnings.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/details/[slug].ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/latest-active-slug.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/live-opportunities.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/live.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/listings/submissions/[slug].ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| c | `rule6.raw-json-unparsed` | `src/pages/api/location.ts` | 49 | matches response.json not request.json | n/a (rule should not match response.json) |
| b | `rule1.no-db-in-routes` | `src/pages/api/pow/create.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/pow/edit.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/pow/get.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/search/[query].ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/search/[query].ts` | 9 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor/verification.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/[slug]/listing.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/[slug]/submissions.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/index.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/is-create-allowed.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/listings/verify-external-payment.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/local-talent/export.ts` | 8 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/local-talent/index.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/index.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/invite-verify.ts` | 7 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/invite.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/remove.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/members/update-role.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/add-payment.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/export.ts` | 6 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/reject.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/toggle-winner.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/update-label.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsor-dashboard/submission/update-notes.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/check-name.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/check-slug.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/create.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/edit.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/index.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/list.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/stats.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/update-entity-name.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/sponsors/usersponsor-details.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/submission/check.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/submission/create.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/submission/get.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/submission/update.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule2.fetch-non-literal` | `src/pages/api/tokens/index.ts` | 22 | safe-fetch helper planned | src/lib/server/safe-fetch (planned helper) |
| c | `rule6.raw-json-unparsed` | `src/pages/api/tokens/index.ts` | 31 | matches response.json not request.json | n/a (rule should not match response.json) |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/create.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/edit.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/pfps.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/referral/verify.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/resolve-privy-dids.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/search.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/update-email-settings.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/update-survey.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/update.ts` | 5 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |
| b | `rule1.no-db-in-routes` | `src/pages/api/user/username.ts` | 4 | ADR-0028 data layer | ADR-0028: move queries to src/lib/server/data |

Remove a `nosemgrep` comment in the same PR that lands the real fix. Do not add application paths to `.semgrepignore`.

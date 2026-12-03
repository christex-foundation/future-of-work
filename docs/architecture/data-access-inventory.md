# Data access inventory

Reference for [ADR-0028](../adr/0028-data-access-layer.md). Counts match the command below on the tree that added this file.

## How the list was generated

A file is in this inventory when it statically imports the runtime client, dynamically imports it, constructs `PrismaClient`, or imports `mysql2`. Type-only imports from `@/prisma/client` or `@/prisma/models` are not the client and are not listed.

```
rg -l -g '*.ts' -g '*.tsx' -g '*.js' -g '*.mjs' -g '*.cjs' -g '!node_modules/**' -g '!.next/**' \
  "from '@/prisma'|from \"@/prisma\"|mysql2/promise|new PrismaClient"
```

That command prints 205 paths. `src/app/healthz/route.ts` is the 206th. It loads the client with `import('@/prisma')`, which the static pattern misses. Call sites are matches of `prisma.` plus an identifier in those 206 files. The total is 488. Inner writes inside a `$transaction` callback use the callback argument and are not in the 488. Six files open `$transaction`. ADR-0028 lists them.

Updated (ADR-0029): `scripts/cleanup/check-remove-list.mjs` scans `prisma.config.ts` for imports. It does not load the client. It is not in the 206. The old `docs/strip/check-strip.mjs` only mentioned `prisma.config` in a string.

There is no `src/lib/server/data/` directory yet.

## Domain summary

| Domain | Files | Call sites | Ownership |
| --- | --- | --- | --- |
| images | 2 | 5 | User photo, sponsor logo, or grant applicant |
| og | 1 | 4 | Submission or PoW owner, or the listing sponsor |
| submissions | 17 | 37 | Applicant, or the listing's sponsor |
| grants | 24 | 61 | Sponsor team, or the applicant |
| listings | 46 | 106 | Public catalog, or the listing's sponsor. GOD may bypass on publish |
| sponsors | 24 | 54 | Sponsor team. Some actions require team ADMIN or GOD |
| users | 16 | 40 | The user. GOD for sponsor switch and the DID resolution route |
| comments | 4 | 11 | Author for delete. Listing point of contact for pin |
| notifications | 5 | 13 | Signed public routes, or system context for delivery |
| agents | 5 | 7 | Public registration. Signed-in user for claim |
| auth | 9 | 19 | Builds the context. Not a product domain |
| feed | 7 | 25 | Public feed. User-owned PoW and likes |
| hackathons | 15 | 34 | Public catalog. User-owned subscribe |
| credits | 3 | 22 | Ledger owner |
| wallet | 3 | 4 | The user |
| homepage | 7 | 20 | Public aggregates |
| search | 1 | 6 | Public search |
| pro | 3 | 8 | The user |
| spam | 1 | 5 | The caller who disputes their own row |
| tokens | 1 | 6 | Reference data |
| health | 1 | 1 | Public ping |
| scripts | 10 | 0 | System context. `mysql2` today |
| client | 1 | 0 | `src/prisma.ts` only |

206 files. 488 call sites. Line counts below are `wc -l` of the current file, not the future diff.

## Images

Ownership is mixed by `source`. `user` is the caller's own photo. `sponsor` is the current sponsor logo, and the route also requires team role `ADMIN` or `MEMBER`. `description` should be a listing or grant the caller's sponsor owns. The three grant sources should be the applicant or that grant's sponsor.

Gaps:

- `src/app/api/image/delete/route.ts:141` allows a description delete for any user who has a sponsor membership. The listing lookup at line 152 is not filtered by `sponsorId`. The 409 body at line 169 returns `bountyTitle` and `bountyId` for any bounty whose description contains the public id.
- `src/app/api/image/delete/route.ts:43` treats an empty reference list as allowed. `every` on an empty array is true. A signed-in user can delete a grant-folder image that no tranche references (line 275).
- `src/app/api/image/sign/route.ts:73` checks sponsor membership only when `source` is `description`. Sources `user`, `sponsor`, `grant-event-pictures`, `grant-event-receipts`, and `grant-agentic-receipts` get an upload signature for any signed-in user.
- The delete route's reference query is `$queryRaw` with `CAST(... AS CHAR)` and `LIKE` (`src/app/api/image/delete/route.ts:59`). That is MySQL SQL. The new function does not add another raw query.

Files: 2. Call sites: 5. Lines: 458.

- `src/app/api/image/delete/route.ts` (4 calls, 322 lines)
- `src/app/api/image/sign/route.ts` (1 call, 136 lines)

## OG

The write should be user-owned. A submission update is allowed for that submission's user, or for the sponsor of its listing. A PoW update is allowed for that PoW's user.

`src/app/api/og/get/route.ts` does not import the client. It is out of this list.

Gap:

- `src/app/api/og/update/route.ts:141` loads a submission or a PoW by id and updates `ogImage` at line 87. The signed-in user id is not in the `where`. A missing id is 404. An id the caller does not own is updated.

Files: 1. Call sites: 4. Lines: 174.

- `src/app/api/og/update/route.ts` (4 calls, 174 lines)

## Submissions

Applicant create, update, and get are user-owned. `src/pages/api/submission/get.ts:21` already filters on `userId` and `listingId`. Review actions (label, notes, reject, winner, payment, export) are sponsor-team-owned through the listing. `GET /api/listings/submissions/[slug]` is a public read of announced winners. It returns public columns only (`src/pages/api/listings/submissions/[slug].ts:73`).

`src/pages/api/agents/submissions/create.ts` and `src/pages/api/agents/submissions/update.ts` do not import the client. They call `createSubmission` and `updateSubmission`. They change in the same pull request as those functions.

Gaps:

- `src/features/auth/utils/checkListingSponsorAuth.ts:39` returns 404 when the listing is missing and 403 when `sponsorId` does not match (line 49). Notes, label, reject, and payment all use that helper after loading the submission by id. See `src/pages/api/sponsor-dashboard/submission/update-notes.ts:28`, `update-label.ts:40`, `reject.ts:38`, and `add-payment.ts:49`. A caller can tell a missing id from someone else's id.

Files: 17. Call sites: 37. Lines: 2848.

- `src/app/api/sponsor-dashboard/submissions/ai/commit-reviewed/route.ts` (5 calls, 305 lines)
- `src/app/api/sponsor-dashboard/submissions/ai/unreviewed/route.ts` (1 call, 121 lines)
- `src/pages/api/listings/[listingId]/submission-count.ts` (1 call, 46 lines)
- `src/pages/api/listings/submissions/[slug].ts` (2 calls, 133 lines)
- `src/pages/api/sponsor-dashboard/[slug]/submissions.ts` (1 call, 162 lines)
- `src/pages/api/sponsor-dashboard/submission/add-payment.ts` (3 calls, 215 lines)
- `src/pages/api/sponsor-dashboard/submission/export-sheets.ts` (1 call, 420 lines)
- `src/pages/api/sponsor-dashboard/submission/export.ts` (1 call, 133 lines)
- `src/pages/api/sponsor-dashboard/submission/reject.ts` (2 calls, 125 lines)
- `src/pages/api/sponsor-dashboard/submission/toggle-winner.ts` (4 calls, 347 lines)
- `src/pages/api/sponsor-dashboard/submission/update-label.ts` (2 calls, 163 lines)
- `src/pages/api/sponsor-dashboard/submission/update-notes.ts` (2 calls, 69 lines)
- `src/pages/api/submission/check.ts` (1 call, 98 lines)
- `src/pages/api/submission/create.ts` (4 calls, 185 lines)
- `src/pages/api/submission/get.ts` (1 call, 51 lines)
- `src/pages/api/submission/kyc/verify-completion.ts` (2 calls, 117 lines)
- `src/pages/api/submission/update.ts` (4 calls, 158 lines)

## Grants

The grant row is sponsor-team-owned. The applicant's own application is user-owned. Published grants are a public catalog. `checkGrantSponsorAuth` is the current sponsor check and has the same 404 versus 403 split.

`src/pages/api/sponsor-dashboard/grants/add-tranche.ts` and `update-application-status.ts` open `prisma.$transaction`.

Gaps:

- `src/features/auth/utils/checkGrantSponsorAuth.ts:17` returns 404 for a missing grant and 403 for another sponsor (line 24). The 403 object includes `sponsorId` (line 32). Current route callers return `error.message` only. The field is still on the object.
- `src/app/api/grants/route.ts:19` reads the `user-id-hint` cookie and loads that user's `location` and `skills` with no session (line 40). The grant list is public. The cookie is not a caller.
- `src/features/grants/queries/get-grant-by-slug.ts:4` loads a grant by `slug` only. `src/pages/api/grants/[slug].ts:22` serves that result with no session. The list query forces a public grant. This detail query does not. The payload includes `sponsorId`, `questions`, `references`, and `airtableId` for an unpublished grant when the slug is known. The route stays public. The query has to require the published public grant.

Files: 24. Call sites: 61. Lines: 3828.

- `src/app/api/grant-application/create/route.ts` (5 calls, 313 lines)
- `src/app/api/grant-application/update/route.ts` (4 calls, 278 lines)
- `src/app/api/grants/route.ts` (2 calls, 101 lines)
- `src/app/api/sponsor-dashboard/grant-application/ai/commit-reviewed/route.ts` (2 calls, 107 lines)
- `src/app/api/sponsor-dashboard/grant-application/ai/unreviewed/route.ts` (1 call, 81 lines)
- `src/app/api/sponsor-dashboard/grants/update-tranche-status/route.ts` (6 calls, 346 lines)
- `src/features/grants/queries/get-grant-by-slug.ts` (1 call, 100 lines)
- `src/features/grants/utils/createTranche.ts` (4 calls, 515 lines)
- `src/features/grants/utils/validateGrantRequest.ts` (2 calls, 100 lines)
- `src/features/grants/utils/validateWalletAddressOwnership.ts` (2 calls, 53 lines)
- `src/pages/api/grant-application/get.ts` (1 call, 59 lines)
- `src/pages/api/grant-application/kyc/verify-completion.ts` (2 calls, 122 lines)
- `src/pages/api/grants/delete/[id].ts` (1 call, 56 lines)
- `src/pages/api/grants/live.ts` (2 calls, 99 lines)
- `src/pages/api/grants/update/[id].ts` (1 call, 46 lines)
- `src/pages/api/sponsor-dashboard/grants/[slug]/applications.ts` (4 calls, 259 lines)
- `src/pages/api/sponsor-dashboard/grants/[slug]/index.ts` (3 calls, 98 lines)
- `src/pages/api/sponsor-dashboard/grants/[slug]/tranches.ts` (3 calls, 138 lines)
- `src/pages/api/sponsor-dashboard/grants/add-tranche.ts` (2 calls, 110 lines)
- `src/pages/api/sponsor-dashboard/grants/approved-grantees.ts` (1 call, 88 lines)
- `src/pages/api/sponsor-dashboard/grants/update-application-status.ts` (5 calls, 459 lines)
- `src/pages/api/sponsor-dashboard/grants/update-label.ts` (2 calls, 124 lines)
- `src/pages/api/sponsor-dashboard/grants/update-notes.ts` (2 calls, 69 lines)
- `src/pages/api/sponsor-dashboard/grants/update-ship-progress.ts` (3 calls, 107 lines)

## Listings

Active listings are a public catalog. Draft, publish, update, delete, unpublish, scout, and payment verification are sponsor-team-owned. GOD may publish without the current sponsor matching. The publish route computes `isNotGodUser` from `user.role !== "GOD"`.

`src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` opens a transaction and runs `$executeRawUnsafe` (line 489) with MySQL `ON DUPLICATE KEY UPDATE`. New functions do not add raw SQL. `src/pages/api/listings/category-earnings.ts:36` and `src/pages/api/listings/[listingId]/related.ts:132` also use MySQL-shaped raw queries. `src/pages/earn/t/[slug]/index.tsx` has three `$queryRaw` calls.

`GET /api/listings/live` calls `getPrivyToken` and continues when the token is missing (`src/pages/api/listings/live.ts:33`). It is a public route with an optional session. It is on the draft list.

The dashboard listing read returns 403 when `sponsorId` does not equal `currentSponsorId` (`src/pages/api/sponsor-dashboard/[slug]/listing.ts`). The publish route is the GOD bypass named above.

Gaps:

- `getListingDetailsBySlug` filters on `slug` and `isActive` only (`src/pages/api/listings/details/[slug].ts:12`). It does not require `isPublished` or `isPrivate: false`. The list query does. A private or unpublished listing is readable by slug with no session. The route stays public. The query has to match the list filter.
- `GET /api/sponsor-dashboard/listing/check-slug` has no session. `checkSlug` in `src/features/listing-builder/utils/getValidSlug.ts:17` reports whether any bounty uses that slug, including a draft. The route file does not import the client. It is not on the public list.
- `POST /api/sponsor-dashboard/listing/email-estimate` has no session. It calls `getEmailEstimate` in `src/features/listing-builder/components/Form/Boost/server-queries.ts`, which does import the client, and returns a count. It is not on the public list.

Files: 46. Call sites: 106. Lines: 10276.

- `src/app/api/listings/bookmark/status/route.ts` (1 call, 67 lines)
- `src/app/api/listings/bookmark/toggle/route.ts` (3 calls, 74 lines)
- `src/app/api/listings/count/route.ts` (2 calls, 127 lines)
- `src/app/api/listings/route.ts` (2 calls, 125 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/announce/route.ts` (7 calls, 505 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/delete/route.ts` (1 call, 63 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/publish/route.ts` (2 calls, 169 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/scout/invite/[userId]/route.ts` (3 calls, 105 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` (8 calls, 627 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/total-payments-made/route.ts` (1 call, 63 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/unpublish/route.ts` (4 calls, 163 lines)
- `src/app/api/sponsor-dashboard/listing/[id]/update/route.ts` (2 calls, 115 lines)
- `src/app/api/sponsor-dashboard/listing/draft/route.ts` (2 calls, 165 lines)
- `src/app/api/sponsor-dashboard/listing/featured-posts/route.ts` (1 call, 18 lines)
- `src/app/api/sponsor-dashboard/templates/[slug]/route.ts` (1 call, 55 lines)
- `src/app/api/sponsor-dashboard/templates/route.ts` (1 call, 124 lines)
- `src/features/listing-builder/components/Form/Boost/server-queries.ts` (2 calls, 88 lines)
- `src/features/listing-builder/utils/contextBuilder.ts` (2 calls, 83 lines)
- `src/features/listing-builder/utils/getValidSlug.ts` (2 calls, 101 lines)
- `src/features/listing-builder/utils/listingTransformationPipe.ts` (1 call, 253 lines)
- `src/features/listing-builder/utils/postListingSaveOperation.ts` (1 call, 235 lines)
- `src/features/listing-builder/utils/sponsorVerification.ts` (3 calls, 201 lines)
- `src/features/listing-builder/utils/winnerResets.ts` (5 calls, 148 lines)
- `src/features/listings/utils/createPayment.ts` (2 calls, 229 lines)
- `src/features/listings/utils/validateSubmissionRequest.ts` (2 calls, 65 lines)
- `src/pages/api/listings/[listingId]/related.ts` (3 calls, 185 lines)
- `src/pages/api/listings/[listingId]/winners.ts` (1 call, 69 lines)
- `src/pages/api/listings/bookmarks.ts` (1 call, 61 lines)
- `src/pages/api/listings/category-earnings.ts` (1 call, 78 lines)
- `src/pages/api/listings/details/[slug].ts` (1 call, 102 lines)
- `src/pages/api/listings/latest-active-slug.ts` (2 calls, 71 lines)
- `src/pages/api/listings/live-opportunities.ts` (1 call, 47 lines)
- `src/pages/api/listings/live.ts` (2 calls, 96 lines)
- `src/pages/api/sponsor-dashboard/[slug]/listing.ts` (3 calls, 137 lines)
- `src/pages/api/sponsor-dashboard/listings/index.ts` (1 call, 133 lines)
- `src/pages/api/sponsor-dashboard/listings/is-create-allowed.ts` (1 call, 39 lines)
- `src/pages/api/sponsor-dashboard/listings/verify-external-payment.ts` (4 calls, 328 lines)
- `src/pages/earn/claim/[claimCode].tsx` (1 call, 643 lines)
- `src/pages/earn/index.tsx` (3 calls, 223 lines)
- `src/pages/earn/leaderboard/index.tsx` (4 calls, 308 lines)
- `src/pages/earn/r/[slug].tsx` (2 calls, 616 lines)
- `src/pages/earn/regions/[slug]/all.tsx` (1 call, 185 lines)
- `src/pages/earn/regions/[slug]/index.tsx` (1 call, 190 lines)
- `src/pages/earn/s/[slug].tsx` (1 call, 406 lines)
- `src/pages/earn/t/[slug]/edit.tsx` (1 call, 1107 lines)
- `src/pages/earn/t/[slug]/index.tsx` (10 calls, 1284 lines)

## Sponsors

Team membership, invites, and sponsor edits are sponsor-team-owned. Invite send allows GOD or team `ADMIN` (`src/pages/api/member-invites/send.ts:68`). Local-talent export allows GOD or a chapter core member (`src/pages/api/sponsor-dashboard/local-talent/export.ts:51`). Name and slug checks, the public sponsor page, and chapter regions are public reads.

`src/pages/api/member-invites/verify.ts:20` is public and gated by the invite token. The response includes the invited email (line 38). The token is the credential. It stays on the public list.

`src/utils/chapterRegion.ts` caches chapter rows for region labels. It is a public reference read. `src/pages/api/sponsor-dashboard/local-talent/index.ts:71` uses `$queryRaw`.

Files: 24. Call sites: 54. Lines: 2914.

- `src/app/api/user-sponsors/route.ts` (1 call, 45 lines)
- `src/features/sponsor-dashboard/utils/createSponsorEmailSettings.ts` (2 calls, 25 lines)
- `src/pages/api/chapters/[chapterId]/core-members.ts` (1 call, 80 lines)
- `src/pages/api/member-invites/send.ts` (3 calls, 127 lines)
- `src/pages/api/member-invites/verify.ts` (1 call, 46 lines)
- `src/pages/api/sponsor-dashboard/application/export-sheets.ts` (1 call, 421 lines)
- `src/pages/api/sponsor-dashboard/application/export.ts` (1 call, 122 lines)
- `src/pages/api/sponsor-dashboard/local-talent/export.ts` (2 calls, 207 lines)
- `src/pages/api/sponsor-dashboard/local-talent/index.ts` (2 calls, 154 lines)
- `src/pages/api/sponsor-dashboard/members/index.ts` (2 calls, 71 lines)
- `src/pages/api/sponsor-dashboard/members/remove.ts` (5 calls, 98 lines)
- `src/pages/api/sponsor-dashboard/members/update-role.ts` (3 calls, 98 lines)
- `src/pages/api/sponsor/verification.ts` (3 calls, 135 lines)
- `src/pages/api/sponsors/check-name.ts` (1 call, 49 lines)
- `src/pages/api/sponsors/check-slug.ts` (1 call, 49 lines)
- `src/pages/api/sponsors/create.ts` (4 calls, 135 lines)
- `src/pages/api/sponsors/edit.ts` (3 calls, 165 lines)
- `src/pages/api/sponsors/index.ts` (1 call, 40 lines)
- `src/pages/api/sponsors/list.ts` (3 calls, 123 lines)
- `src/pages/api/sponsors/stats.ts` (8 calls, 176 lines)
- `src/pages/api/sponsors/update-entity-name.ts` (1 call, 51 lines)
- `src/pages/api/sponsors/usersponsor-details.ts` (3 calls, 110 lines)
- `src/pages/earn/[sponsor]/index.tsx` (1 call, 103 lines)
- `src/utils/chapterRegion.ts` (1 call, 284 lines)

## Users

Profile reads and writes are user-owned. GOD may set `currentSponsorId` and `hackathonId` (`src/pages/api/user/update.ts:36`). `src/pages/api/user/resolve-privy-dids.ts:2060` rejects any caller whose role is not `GOD` before it reads. That file is 2110 lines because it holds a hardcoded id list. The list stays out of this inventory. The pull request that moves it edits the two queries, not the list.

`src/pages/api/user/pfps.ts` returns `id` and `photo` for any id, with no session (line 22). Profile photos are already public on listings. It is on the draft public list.

`src/pages/api/user/referral/verify.ts:19` is a public invite check. It returns the inviter's id, name, and photo, and a remaining count. It is on the draft public list.

`src/app/api/user/stats/route.ts:29` uses `$queryRaw`.

Files: 16. Call sites: 40. Lines: 3545.

- `src/app/api/user/complete-profile/route.ts` (8 calls, 314 lines)
- `src/app/api/user/route.ts` (1 call, 47 lines)
- `src/app/api/user/stats/route.ts` (1 call, 91 lines)
- `src/features/membership/utils/refreshUserMembershipLevel.ts` (3 calls, 101 lines)
- `src/features/talent/utils/generateUniqueRandomUsername.ts` (1 call, 51 lines)
- `src/pages/api/user/create.ts` (3 calls, 144 lines)
- `src/pages/api/user/edit.ts` (3 calls, 169 lines)
- `src/pages/api/user/pfps.ts` (1 call, 43 lines)
- `src/pages/api/user/referral/verify.ts` (2 calls, 47 lines)
- `src/pages/api/user/resolve-privy-dids.ts` (2 calls, 2110 lines)
- `src/pages/api/user/search.ts` (2 calls, 101 lines)
- `src/pages/api/user/update-email-settings.ts` (4 calls, 70 lines)
- `src/pages/api/user/update-survey.ts` (2 calls, 70 lines)
- `src/pages/api/user/update.ts` (4 calls, 96 lines)
- `src/pages/api/user/username.ts` (1 call, 56 lines)
- `src/utils/referralCodeGenerator.ts` (2 calls, 35 lines)

## Comments

Delete is user-owned by `authorId`. Pin is the listing point of contact. `fetchComments` is a public read.

`src/pages/api/agents/comments/create.ts` calls `createComment`. `src/pages/api/agents/comments/[id].ts` calls `fetchComments`. Neither file imports the client.

Gaps:

- `src/pages/api/comment/[id]/delete.ts:25` loads the comment by id, then returns 403 when `authorId` is not the caller (line 29).
- `src/pages/api/comment/[id]/pin.ts:29` returns 404 when the comment is missing and 403 when the caller is not the point of contact (line 45).

Files: 4. Call sites: 11. Lines: 506.

- `src/features/comments/utils/fetchComments.ts` (3 calls, 120 lines)
- `src/pages/api/comment/[id]/delete.ts` (3 calls, 57 lines)
- `src/pages/api/comment/[id]/pin.ts` (2 calls, 89 lines)
- `src/pages/api/comment/create.ts` (3 calls, 240 lines)

## Notifications

There is no notifications table access beyond email logs and email settings in these files. `deliverQueuedEmail` runs in the request when the queue URL is unset. It moves under `SystemAuthContext` with job `"email"`. `queueEmail.ts` does not import the client.

`src/pages/api/email/unsubscribe.ts` checks an HMAC (line 32) and then writes. `src/pages/api/email/webhook/index.ts` checks the provider signature (line 110) and then writes. Both are public routes with their own credential. Manual welcome routes import an auth helper. They are not on the public list.

Files: 5. Call sites: 13. Lines: 438.

- `src/features/emails/utils/deliver-queued-email.ts` (1 call, 80 lines)
- `src/pages/api/email/manual/welcome-sponsor.ts` (2 calls, 68 lines)
- `src/pages/api/email/manual/welcome-talent.ts` (2 calls, 72 lines)
- `src/pages/api/email/unsubscribe.ts` (3 calls, 68 lines)
- `src/pages/api/email/webhook/index.ts` (5 calls, 150 lines)

## Agents

`POST /api/agents` creates a user and an agent with no session (`src/pages/api/agents/index.ts:66`). That is open registration. It is on the public list. The write is `registerAgent`, which takes no auth context. ADR-0028 names it next to the Privy lookup and the health ping. A job does not call it.

`GET /api/agents` returns a short description and is public. Claim (`src/pages/api/agents/claim.ts`) is a signed-in user and opens a transaction. Listing and status routes under `src/pages/api/agents/` import an auth helper. The agent listing detail still filters on `isActive` and agent access, not on `isPublished` (`src/pages/api/agents/listings/details/[slug].ts:15`). There is no `Worker` in this tree. `queueAgent.ts` does not import the client.

Files: 5. Call sites: 7. Lines: 535.

- `src/pages/api/agents/claim.ts` (3 calls, 172 lines)
- `src/pages/api/agents/index.ts` (1 call, 155 lines)
- `src/pages/api/agents/listings/details/[slug].ts` (1 call, 108 lines)
- `src/pages/api/agents/listings/live.ts` (1 call, 61 lines)
- `src/pages/api/agents/status.ts` (1 call, 39 lines)

## Auth

These files build the context or check ownership. They are not a product domain. `withAuth`, `withSponsorAuth`, `getUserSession`, `getSponsorSession`, and `getAgentSession` become the only callers of `findActiveUserByPrivyDid`. `withAgentAuth` does not import the client today.

`checkListingSponsorAuth` moves into `data/listings.ts`. `checkGrantSponsorAuth` moves into `data/grants.ts`. `handleInvite.ts` opens a transaction and moves with sponsor invites.

`src/pages/api/auth/[...nextauth].ts` is the OAuth callback, so it is public. The write at line 83 updates `linkedTwitter` for the user loaded by the Privy token (line 64). After the move it calls a user-owned function with the context that token produced. A missing token does not write.

Files: 9. Call sites: 19. Lines: 778.

- `src/features/auth/utils/checkGrantSponsorAuth.ts` (1 call, 38 lines)
- `src/features/auth/utils/checkListingSponsorAuth.ts` (1 call, 82 lines)
- `src/features/auth/utils/getAgentSession.ts` (1 call, 64 lines)
- `src/features/auth/utils/getSponsorSession.ts` (1 call, 121 lines)
- `src/features/auth/utils/getUserSession.ts` (1 call, 74 lines)
- `src/features/auth/utils/handleInvite.ts` (9 calls, 148 lines)
- `src/features/auth/utils/withAuth.ts` (1 call, 46 lines)
- `src/features/auth/utils/withSponsorAuth.ts` (1 call, 62 lines)
- `src/pages/api/auth/[...nextauth].ts` (3 calls, 143 lines)

## Feed

Feed reads are public. PoW create and edit are user-owned. Likes go through `src/services/likeService.ts` and are user-owned.

Gaps:

- `src/pages/api/pow/get.ts:12` takes `userId` from the query string and returns every PoW column for that user (line 24). There is no session.
- `src/app/api/homepage/feed/route.ts:9` is a public homepage widget. It returns the latest five active submissions, including submitter names, and it does not require winners to be announced. The route stays public. The query has to drop rows that are not ready to show.

`src/pages/api/feed/get.ts:34` calls `getPrivyToken` and continues when the token is missing. It is a public route with an optional session. `src/pages/api/feed/[type]/[id]/get.ts` has no session check. Treat it as a public post read and confirm the selected columns in its pull request. It is on the draft list.

Files: 7. Call sites: 25. Lines: 1289.

- `src/app/api/homepage/feed/route.ts` (1 call, 33 lines)
- `src/pages/api/feed/[type]/[id]/get.ts` (4 calls, 339 lines)
- `src/pages/api/feed/get.ts` (8 calls, 549 lines)
- `src/pages/api/pow/create.ts` (1 call, 88 lines)
- `src/pages/api/pow/edit.ts` (4 calls, 132 lines)
- `src/pages/api/pow/get.ts` (1 call, 48 lines)
- `src/services/likeService.ts` (6 calls, 100 lines)

## Hackathons

Catalog, slug, public stats, and the hackathon pages are public reads. Subscribe toggle is user-owned. `src/app/api/hackathon/route.ts:14` uses the same unsigned `user-id-hint` cookie as the grants list.

Gap:

- `src/pages/api/hackathon/subscribe/get.ts:27` returns every `SubscribeHackathon` row for the slug, including `userId` (the model has no `select`). There is no session. This route is not on the public list.

`src/pages/earn/hackathon/talent-olympics.tsx:1161` uses `$queryRaw`. The hackathon page files are large. Each page that is over 400 lines is its own pull request, and the diff is the query.

Files: 15. Call sites: 34. Lines: 3946.

- `src/app/api/hackathon/route.ts` (2 calls, 70 lines)
- `src/pages/api/hackathon/[slug].ts` (1 call, 48 lines)
- `src/pages/api/hackathon/list.ts` (3 calls, 97 lines)
- `src/pages/api/hackathon/listings.ts` (4 calls, 138 lines)
- `src/pages/api/hackathon/public-stats.ts` (3 calls, 53 lines)
- `src/pages/api/hackathon/stats.ts` (6 calls, 88 lines)
- `src/pages/api/hackathon/subscribe/get.ts` (2 calls, 42 lines)
- `src/pages/api/hackathon/subscribe/toggle.ts` (4 calls, 69 lines)
- `src/pages/api/sponsor-dashboard/active-hackathons.ts` (1 call, 48 lines)
- `src/pages/earn/hackathon/breakout.tsx` (1 call, 415 lines)
- `src/pages/earn/hackathon/cypherpunk.tsx` (1 call, 407 lines)
- `src/pages/earn/hackathon/frontier.tsx` (1 call, 409 lines)
- `src/pages/earn/hackathon/mobius.tsx` (1 call, 542 lines)
- `src/pages/earn/hackathon/redacted.tsx` (1 call, 260 lines)
- `src/pages/earn/hackathon/talent-olympics.tsx` (3 calls, 1260 lines)

## Credits

`allocateCredits.ts` writes the ledger (18 call sites, 11 of them mutations). That is the highest-risk read-write helper after payments. Callers must pass a user or system context, and the function scopes the ledger row to the user id it was given by that context, not by an unchecked argument. History is a user-owned read. `creditAggregate.ts` is a read helper.

Files: 3. Call sites: 22. Lines: 504.

- `src/app/api/user/credit/history/route.ts` (2 calls, 189 lines)
- `src/features/credits/utils/allocateCredits.ts` (18 calls, 292 lines)
- `src/features/credits/utils/creditAggregate.ts` (2 calls, 23 lines)

## Wallet

Activity, assets, and the signed-transaction route are user-owned. `src/app/api/wallet/create-signed-transaction/route.ts` is 455 lines. Its pull request moves the queries and leaves the signing code in the route.

Files: 3. Call sites: 4. Lines: 563.

- `src/app/api/wallet/activity/route.ts` (1 call, 55 lines)
- `src/app/api/wallet/assets/route.ts` (1 call, 53 lines)
- `src/app/api/wallet/create-signed-transaction/route.ts` (2 calls, 455 lines)

## Homepage

Counts, recent earners, stats, the sitemap, and the home page are public reads. `src/app/sitemap.ts` is 741 lines and `src/app/api/homepage/sponsor-stage/route.ts` is 668 lines. Each is its own pull request. Sponsor stage contains an auth marker, so confirm whether anonymous callers get a response before putting it on the public list. It is not on the draft list until that is confirmed.

Files: 7. Call sites: 20. Lines: 1752.

- `src/app/api/homepage/recent-earners/route.ts` (1 call, 74 lines)
- `src/app/api/homepage/sponsor-count/route.ts` (1 call, 36 lines)
- `src/app/api/homepage/sponsor-stage/route.ts` (4 calls, 668 lines)
- `src/app/api/homepage/stats/route.ts` (4 calls, 101 lines)
- `src/app/api/homepage/user-count/route.ts` (1 call, 38 lines)
- `src/app/sitemap.ts` (8 calls, 741 lines)
- `src/pages/index.tsx` (1 call, 94 lines)

## Search

`src/pages/api/search/[query].ts` is a public read. It has five `$queryRawUnsafe` calls (lines 158, 324, 335, 354, and 364). The pull request does not add raw SQL. If the search cannot be written with the Prisma query API, the pull request says so and waits for the engine decision.

Files: 1. Call sites: 6. Lines: 396.

- `src/pages/api/search/[query].ts` (6 calls, 396 lines)

## Pro

Upgrade is user-owned. `src/app/api/user/pro/upgrade/route.ts:53` uses `$queryRaw`. Perks import an auth helper. The pro listing page is a read.

Files: 3. Call sites: 8. Lines: 301.

- `src/app/api/pro/perks/route.ts` (2 calls, 44 lines)
- `src/app/api/user/pro/upgrade/route.ts` (5 calls, 130 lines)
- `src/pages/earn/t/[slug]/pro.tsx` (1 call, 127 lines)

## Spam

`src/app/api/spam-dispute/route.ts` imports an auth helper. The pull request scopes the dispute to the caller's submission or application. This inventory did not re-check that predicate line by line.

Files: 1. Call sites: 5. Lines: 198.

- `src/app/api/spam-dispute/route.ts` (5 calls, 198 lines)

## Tokens

`src/server/tokenList.ts` is reference data used by payment routes. It is not user-owned. Callers inside `data/` may read it. Route handlers stop importing the client from this file. The function takes no owner filter.

Files: 1. Call sites: 6. Lines: 303.

- `src/server/tokenList.ts` (6 calls, 303 lines)

## Health

`src/app/healthz/route.ts:17` dynamically imports `@/prisma` and runs `SELECT 1` (line 23). It is a public route. It calls `pingDatabase`. The Semgrep rule matches dynamic import because of this file.

Files: 1. Call sites: 1. Lines: 38.

- `src/app/healthz/route.ts` (1 call, 38 lines)

## Scripts

Ten scripts import `mysql2`. They have zero Prisma call sites. They are dev seeds. They call `data/` with `SystemAuthContext` and do not gain new `mysql2` calls. They are last in the sequence because the engine is not chosen.

There is no cron route and no admin package. GOD checks are in the user, sponsor, and listing files above.

Files: 10. Call sites: 0. Lines: 2080.

- `scripts/read-bounties.mjs` (0 calls, 29 lines)
- `scripts/seed-bounty-templates.mjs` (0 calls, 297 lines)
- `scripts/seed-feed-pow.mjs` (0 calls, 134 lines)
- `scripts/seed-listings.mjs` (0 calls, 615 lines)
- `scripts/seed-project-templates.mjs` (0 calls, 403 lines)
- `scripts/seed-requirements.mjs` (0 calls, 86 lines)
- `scripts/seed-submissions.mjs` (0 calls, 217 lines)
- `scripts/unseed-feed-pow.mjs` (0 calls, 37 lines)
- `scripts/unseed-listings.mjs` (0 calls, 58 lines)
- `scripts/update-bounty-descriptions.mjs` (0 calls, 204 lines)

## Client

`src/prisma.ts` constructs the client. It stays. Domain modules are the only other importers when the move is done. The file also selects the PlanetScale adapter for that provider. The data functions do not branch on the adapter.

Files: 1. Call sites: 0. Lines: 57.

- `src/prisma.ts` (0 calls, 57 lines)

## Pull request sequence

Each row is one pull request into `integration`. One domain per pull request. The line count is the sum of current file lengths, which is the upper bound. The cap is about 400 non-test lines of diff. A file longer than 400 lines is its own pull request, and the diff changes the query.

The first row is not a domain. Images need a context type and a session reader that loads `role` and `currentSponsorId`. Putting that in a pull request with no caller would add a type nobody uses. It lands with the Semgrep rule, before the image routes, so the image pull request is the first domain and stays under the cap.

| # | Domain | Files | Lines |
| --- | --- | --- | --- |
| 1 | auth | `withAuth.ts`, `withSponsorAuth.ts`, `getUserSession.ts`, `getSponsorSession.ts`, `getAgentSession.ts`, new `public-routes.ts`, Semgrep rule, public-route test | 367 plus the new files |
| 2 | images | `src/app/api/image/delete/route.ts` | 322 |
| 3 | images | `src/app/api/image/sign/route.ts` | 136 |
| 4 | og | `src/app/api/og/update/route.ts` | 174 |
| 5 | submissions | `submission/create.ts`, `agents/submissions/create.ts` | 185 + 109 = 294 |
| 6 | submissions | `submission/update.ts`, `agents/submissions/update.ts`, `submission/get.ts` | 158 + 116 + 51 = 325 |
| 7 | submissions | `submission/check.ts`, `submission/kyc/verify-completion.ts` | 98 + 117 = 215 |
| 8 | submissions | `update-notes.ts`, `update-label.ts`, `reject.ts` | 69 + 163 + 125 = 357 |
| 9 | submissions | `toggle-winner.ts` | 347 |
| 10 | submissions | `add-payment.ts` | 215 |
| 11 | submissions | `submissions/ai/commit-reviewed/route.ts` | 305 |
| 12 | submissions | `submissions/ai/unreviewed/route.ts`, `sponsor-dashboard/[slug]/submissions.ts` | 121 + 162 = 283 |
| 13 | submissions | `listings/submissions/[slug].ts`, `listings/[listingId]/submission-count.ts` | 133 + 46 = 179 |
| 14 | submissions | `submission/export.ts` | 133 |
| 15 | submissions | `submission/export-sheets.ts` | 420, query only |
| 16 | credits | `allocateCredits.ts`, `creditAggregate.ts` | 292 + 23 = 315 |
| 17 | grants | `update-tranche-status/route.ts` | 346 |
| 18 | grants | `update-application-status.ts` | 459, query only |
| 19 | grants | `add-tranche.ts`, `update-ship-progress.ts`, `grants/update-notes.ts` | 110 + 107 + 69 = 286 |
| 20 | grants | `createTranche.ts` | 515, query only |
| 21 | grants | `grant-application/create/route.ts` | 313 |
| 22 | grants | `grant-application/update/route.ts` | 278 |
| 23 | grants | `grant-application/kyc/verify-completion.ts`, `grant-application/get.ts`, `grants/delete/[id].ts`, `grants/update/[id].ts` | 122 + 59 + 56 + 46 = 283 |
| 24 | listings | `listing/[id]/delete`, `unpublish`, `listing/draft` | 63 + 163 + 165 = 391 |
| 25 | listings | `publish`, `listing/[id]/update`, `listings/is-create-allowed.ts` | 169 + 115 + 39 = 323 |
| 26 | listings | `listing/[id]/announce/route.ts` | 505, query only |
| 27 | listings | `listing/[id]/scout/route.ts` | 627, query only |
| 28 | listings | `scout/invite/[userId]/route.ts`, `total-payments-made/route.ts` | 105 + 63 = 168 |
| 29 | listings | `listings/verify-external-payment.ts` | 328 |
| 30 | listings | `winnerResets.ts`, `postListingSaveOperation.ts` | 148 + 235 = 383 |
| 31 | listings | `createPayment.ts` | 229 |
| 32 | listings | `sponsorVerification.ts`, `getValidSlug.ts` | 201 + 101 = 302 |
| 33 | sponsors | `members/remove.ts`, `members/update-role.ts`, `members/index.ts`, `createSponsorEmailSettings.ts` | 98 + 98 + 71 + 25 = 292 |
| 34 | sponsors | `sponsors/create.ts`, `sponsors/edit.ts`, `update-entity-name.ts` | 135 + 165 + 51 = 351 |
| 35 | sponsors | `member-invites/send.ts`, `handleInvite.ts` | 127 + 148 = 275 |
| 36 | comments | `comment/create.ts`, `agents/comments/create.ts`, `agents/comments/[id].ts` | 240 + 56 + 51 = 347 |
| 37 | comments | `comment/[id]/delete.ts`, `comment/[id]/pin.ts`, `fetchComments.ts` | 57 + 89 + 120 = 266 |
| 38 | feed | `pow/create.ts`, `pow/edit.ts`, `likeService.ts` | 88 + 132 + 100 = 320 |
| 39 | users | `user/update.ts`, `update-survey.ts`, `update-email-settings.ts` | 96 + 70 + 70 = 236 |
| 40 | users | `user/edit.ts`, `user/username.ts`, `referralCodeGenerator.ts` | 169 + 56 + 35 = 260 |
| 41 | users | `user/create.ts`, `refreshUserMembershipLevel.ts`, `generateUniqueRandomUsername.ts` | 144 + 101 + 51 = 296 |
| 42 | users | `user/complete-profile/route.ts` | 314 |
| 43 | wallet | `wallet/create-signed-transaction/route.ts` | 455, query only |
| 44 | agents | `agents/claim.ts`, `agents/index.ts` | 172 + 155 = 327 |
| 45 | spam | `spam-dispute/route.ts` | 198 |
| 46 | pro | `user/pro/upgrade/route.ts`, `pro/perks/route.ts` | 130 + 44 = 174 |

Reads follow, still one domain per pull request, binned under 400 file-lines. Files already named above are not repeated.

| # | Domain | Files | Lines |
| --- | --- | --- | --- |
| 47 | grants | `grants/update-label.ts`, `approved-grantees.ts`, `ai/commit-reviewed`, `ai/unreviewed` | 124 + 88 + 107 + 81 = 400 |
| 48 | grants | `grants/[slug]/applications.ts` | 259 |
| 49 | grants | `grants/[slug]/index.ts`, `tranches.ts`, `grants/live.ts`, `get-grant-by-slug.ts` | 98 + 138 + 99 + 100 = 435, split the last file if the diff exceeds 400 |
| 50 | grants | `validateGrantRequest.ts`, `validateWalletAddressOwnership.ts`, `app/api/grants/route.ts` | 100 + 53 + 101 = 254 |
| 51 | listings | `bookmark/toggle`, `bookmark/status`, `bookmarks.ts` | 74 + 67 + 61 = 202 |
| 52 | listings | `listings/route.ts`, `listings/count/route.ts` | 125 + 127 = 252 |
| 53 | listings | `contextBuilder.ts`, `server-queries.ts`, `listingTransformationPipe.ts` | 83 + 88 + 253 = 424, drop the pipe file into the next row if needed |
| 54 | listings | `validateSubmissionRequest.ts`, `featured-posts`, `templates/route.ts`, `templates/[slug]` | 65 + 18 + 124 + 55 = 262 |
| 55 | listings | `details/[slug].ts`, `live.ts`, `live-opportunities.ts`, `latest-active-slug.ts`, `winners.ts` | 102 + 96 + 47 + 71 + 69 = 385 |
| 56 | listings | `related.ts`, `category-earnings.ts`, `sponsor-dashboard/[slug]/listing.ts`, `listings/index.ts` | 185 + 78 + 137 + 133 = 533, two pull requests at `related.ts` plus the rest (348) |
| 57 | listings | `earn/index.tsx` | 223 |
| 58 | listings | `earn/leaderboard/index.tsx` | 308 |
| 59 | listings | `earn/regions/[slug]/index.tsx`, `regions/[slug]/all.tsx` | 190 + 185 = 375 |
| 60 | listings | `earn/s/[slug].tsx` | 406, query only |
| 61 | listings | `earn/r/[slug].tsx` | 616, query only |
| 62 | listings | `earn/claim/[claimCode].tsx` | 643, query only |
| 63 | listings | `earn/t/[slug]/edit.tsx` | 1107, query only |
| 64 | listings | `earn/t/[slug]/index.tsx` | 1284, query only |
| 65 | sponsors | `sponsors/check-name.ts`, `check-slug.ts`, `sponsors/index.ts`, `user-sponsors/route.ts`, `member-invites/verify.ts` | 49 + 49 + 40 + 45 + 46 = 229 |
| 66 | sponsors | `sponsors/list.ts`, `sponsors/stats.ts`, `usersponsor-details.ts` | 123 + 176 + 110 = 409, move `stats.ts` alone if the diff exceeds 400 |
| 67 | sponsors | `sponsor/verification.ts`, `chapters/[chapterId]/core-members.ts`, `earn/[sponsor]/index.tsx` | 135 + 80 + 103 = 318 |
| 68 | sponsors | `local-talent/index.ts`, `local-talent/export.ts` | 154 + 207 = 361 |
| 69 | sponsors | `application/export.ts` | 122 |
| 70 | sponsors | `application/export-sheets.ts` | 421, query only |
| 71 | sponsors | `chapterRegion.ts` | 284 |
| 72 | users | `user/route.ts`, `user/stats/route.ts`, `user/search.ts`, `user/pfps.ts`, `referral/verify.ts` | 47 + 91 + 101 + 43 + 47 = 329 |
| 73 | users | `resolve-privy-dids.ts` | 2110, the two queries only |
| 74 | feed | `pow/get.ts`, `homepage/feed/route.ts` | 48 + 33 = 81 |
| 75 | feed | `feed/[type]/[id]/get.ts` | 339 |
| 76 | feed | `feed/get.ts` | 549, query only |
| 77 | hackathons | `hackathon/route.ts`, `[slug].ts`, `public-stats.ts`, `subscribe/get.ts`, `subscribe/toggle.ts`, `active-hackathons.ts` | 70 + 48 + 53 + 42 + 69 + 48 = 330 |
| 78 | hackathons | `hackathon/list.ts`, `hackathon/listings.ts`, `hackathon/stats.ts` | 97 + 138 + 88 = 323 |
| 79 | hackathons | `earn/hackathon/redacted.tsx` | 260 |
| 80 | hackathons | `earn/hackathon/breakout.tsx` | 415, query only |
| 81 | hackathons | `earn/hackathon/cypherpunk.tsx` | 407, query only |
| 82 | hackathons | `earn/hackathon/frontier.tsx` | 409, query only |
| 83 | hackathons | `earn/hackathon/mobius.tsx` | 542, query only |
| 84 | hackathons | `earn/hackathon/talent-olympics.tsx` | 1260, query only |
| 85 | credits | `user/credit/history/route.ts` | 189 |
| 86 | wallet | `wallet/activity/route.ts`, `wallet/assets/route.ts` | 55 + 53 = 108 |
| 87 | agents | `agents/listings/details/[slug].ts`, `agents/listings/live.ts`, `agents/status.ts` | 108 + 61 + 39 = 208 |
| 88 | auth | `src/pages/api/auth/[...nextauth].ts` | 143 |
| 89 | homepage | `recent-earners`, `sponsor-count`, `stats`, `user-count`, `pages/index.tsx` | 74 + 36 + 101 + 38 + 94 = 343 |
| 90 | homepage | `homepage/sponsor-stage/route.ts` | 668, query only |
| 91 | homepage | `src/app/sitemap.ts` | 741, query only |
| 92 | search | `search/[query].ts` | 396 |
| 93 | pro | `earn/t/[slug]/pro.tsx` | 127 |
| 94 | tokens | `src/server/tokenList.ts` | 303 |
| 95 | health | `src/app/healthz/route.ts` | 38 |
| 96 | scripts | `read-bounties.mjs`, `unseed-feed-pow.mjs`, `unseed-listings.mjs`, `seed-requirements.mjs`, `seed-feed-pow.mjs` | 29 + 37 + 58 + 86 + 134 = 344 |
| 97 | scripts | `seed-submissions.mjs` | 217 |
| 98 | scripts | `update-bounty-descriptions.mjs` | 204 |
| 99 | scripts | `seed-bounty-templates.mjs` | 297 |
| 100 | scripts | `seed-project-templates.mjs` | 403, query only |
| 101 | scripts | `seed-listings.mjs` | 615, query only |

Rows 49, 53, 56, and 66 are the bins that can cross 400 on file length. Split them on the file boundary named in the row before opening the pull request. `src/features/listing-builder/utils/listingTransformationPipe.ts` is the file to move out of row 53. `src/features/grants/queries/get-grant-by-slug.ts` is the file to move out of row 49. `src/pages/api/sponsors/stats.ts` is the file to move out of row 66.

## Draft public route list

This is the starting contents of `src/lib/server/public-routes.ts`. A route not listed requires a session. Listed routes may still check a signature, a token, or an optional session.

| Method | Path | Why it is public |
| --- | --- | --- |
| GET | `/api/listings/live` | Catalog. Optional session for region |
| GET | `/api/listings/live-opportunities` | Catalog |
| GET | `/api/listings/details/[slug]` | Public listing page. The query must also require published and not private |
| GET | `/api/listings/[listingId]/winners` | Announced winners |
| GET | `/api/listings/[listingId]/submission-count` | Count |
| GET | `/api/listings/submissions/[slug]` | Announced winners, public columns |
| GET | `/api/listings/category-earnings` | Aggregate |
| POST | `/api/sponsor-dashboard/listing/featured-posts` | Returns a count |
| GET | `/api/sponsor-dashboard/templates` | Active templates |
| GET | `/api/sponsor-dashboard/templates/[slug]` | One template |
| GET | `/api/grants` | Published grants. Stop trusting `user-id-hint` |
| GET | `/api/grants/[slug]` | Public grant page. `src/pages/api/grants/[slug].ts` does not import the client. The query must require a published grant |
| GET | `/api/grants/live` | Catalog. Optional session for region (`src/pages/api/grants/live.ts:30`) |
| GET | `/api/hackathon` | Catalog. Stop trusting `user-id-hint` |
| GET | `/api/hackathon/[slug]` | One hackathon |
| GET | `/api/hackathon/public-stats` | Aggregates |
| GET | `/api/sponsors/check-name` | Name availability |
| GET | `/api/sponsors/check-slug` | Slug availability |
| GET | `/api/homepage/recent-earners` | Aggregate |
| GET | `/api/homepage/sponsor-count` | Aggregate |
| GET | `/api/homepage/stats` | Aggregate |
| GET | `/api/homepage/user-count` | Aggregate |
| GET | `/api/homepage/feed` | Five recent submissions. Filter unannounced rows in that pull request |
| GET | `/api/comment/[id]` | Public comments. `src/pages/api/comment/[id]/index.ts` calls `fetchComments` and does not import the client |
| GET | `/api/feed/get` | Feed. Optional session (`src/pages/api/feed/get.ts:34`) |
| GET | `/api/feed/[type]/[id]` | Public post. Confirm selected columns in that pull request |
| GET | `/api/user/pfps` | `id` and `photo` only |
| GET | `/api/user/referral/verify` | Invite code check |
| POST | `/api/user/referral/verify` | Invite code check |
| GET | `/api/email/unsubscribe` | HMAC, not a session |
| POST | `/api/email/unsubscribe` | HMAC, not a session |
| POST | `/api/email/webhook` | Provider signature |
| GET | `/api/agents` | Short description |
| POST | `/api/agents` | Open registration |
| GET | `/api/member-invites/verify` | Invite token |
| GET | `/healthz` | `SELECT 1` |
| GET | `/api/hello` | Static response. No database |
| GET | `/api/server-time` | Timestamp. No database |
| GET | `/api/wallet/price` | Token price. No database |
| POST | `/api/report-listing` | Report form. No database |
| GET | `/sitemap` | Sitemap |
| GET | `/api/auth/[...nextauth]` | OAuth callback |
| POST | `/api/auth/[...nextauth]` | OAuth callback |

These routes have no session and are not on the list. Their pull requests add a real owner check or a real aggregate. They do not get a public entry to silence the test.

- `POST` body on `src/pages/api/hackathon/subscribe/get.ts`. Returns every subscriber `userId`.
- `GET /api/pow/get`. Returns PoW rows for any `userId` query parameter.

`src/pages/api/listings/live.ts` is listed even though it calls `getPrivyToken`. The token is optional. The public list is the source of truth, not the presence of an auth import.

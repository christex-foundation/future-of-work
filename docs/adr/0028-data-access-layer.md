# ADR-0028: All database access goes through src/lib/server/data

- Status: Proposed
- Date: 2026-12-01
- Deciders: Pending review
- Relates to: [ADR-0005](0005-mariadb-prisma-migrations-only.md), [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md), [ADR-0009](0009-src-sldtp-module-boundary.md), [ADR-0014](0014-pages-router-only.md), [data-access inventory](../architecture/data-access-inventory.md), [route inventory](../architecture/route-inventory.json)

Updated: grants removed (cleanup PR 2). Hackathon pages and `/api/hello` are removed (cleanup PR 3). FND-22 adds the route inventory and the auth wrapper matrix.

0028 is the next free number. 0027 is Sentry. 0020 is reserved and is not in this tree. 0025 is [Postgres TLS](0025-postgres-tls-verify.md).

## Context and problem statement

Route handlers, page modules, feature helpers, and seed scripts all open the database themselves. A handler can load or update a row by id with no owner check. Several already do. The misses are listed in the [inventory](../architecture/data-access-inventory.md).

The secure-coding rule this record implements is the following.

- A route handler does not import the database client. Reads and writes go through `src/lib/server/data/`. Each query is scoped to the owner or the tenant.
- A route requires a signed-in caller unless its method and path are on an explicit public list.
- A missing record and a record the caller does not own produce the same not-found response.

CI will run Semgrep in diff-aware mode. An import that already exists on the base branch does not fail the check. A new import outside `src/lib/server/data/` does.

The engine is now settled by [ADR-0031](0031-neon-postgres-with-prisma-adapter-pg.md): Postgres 17 through `@prisma/adapter-pg`. This record still owns the data-access boundary, not the engine.

[ADR-0009](0009-src-sldtp-module-boundary.md) says the planned `platform` module owns the client. That module is not in the tree. Until it exists, the functions live in `src/lib/server/data/`. One later pull request can move that directory under `platform`. Routes do not import `src/prisma.ts` in either place.

## Decision drivers

- One place decides whether a caller may see a row.
- The same functions run on the current client and on a later engine, as long as they stay on the Prisma query API.
- Plain functions. No repository base class and no second policy language.
- Existing auth wrappers stay. They build a context. They stop running queries.

## Considered options

1. Plain async functions in `src/lib/server/data/<domain>.ts`. The first argument is an auth context. Chosen.
2. A Prisma client extension that appends an owner filter to every query.
3. Database row-level security as the only guard.
4. ZenStack, or a class per table.

Option 2 does not fit this schema. Listings are owned by a sponsor, submissions by a user, and public catalog reads have no owner. `User.role === "GOD"` skips the sponsor match on some listing writes. An agent caller is neither a sponsor nor that user. `$queryRaw` and `$executeRawUnsafe` do not pass through a query extension. `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts` already uses `$executeRawUnsafe`.

Option 3 cannot be the only guard. ADR-0005 keeps MySQL, which has no Postgres-style row security. A policy that exists only on Neon would not bind the client this tree runs now. The functions have to agree on both engines. Row-level security may sit under the same functions later. It is not the API.

Option 4 adds a policy language or a class hierarchy for a `where` clause.

## Decision outcome

Option 1.

When the move is done, `src/prisma.ts` is the only file that constructs `PrismaClient`. Domain modules import `prisma` from `@/prisma`. Nothing else does. That includes route handlers, page modules, feature helpers, scripts, and jobs.

There is no `index.ts` barrel and no class. A route imports the function it calls from the domain file.

### Auth context

`User.role` is a free string. The default is `USER`. The cross-tenant check in this code is `role === "GOD"`. `UserSponsors.role` is a different column. Its enum is `ADMIN` or `MEMBER`. Those two roles do not share a type.

```ts
type UserAuthContext = {
  readonly kind: "user";
  readonly userId: string;
  readonly role: string;
  readonly currentSponsorId: string | null;
};

type AgentAuthContext = {
  readonly kind: "agent";
  readonly userId: string;
  readonly agentId: string;
  readonly claimedByUserId: string | null;
  readonly role: string;
  readonly currentSponsorId: null;
};

type SystemAuthContext = {
  readonly kind: "system";
  readonly job: string;
};

type AuthContext = UserAuthContext | AgentAuthContext | SystemAuthContext;
```

`withAuth` today selects `id` and `isBlocked` only. `withSponsorAuth` already selects `id`, `role`, `currentSponsorId`, and `isBlocked`. `withAgentAuth` sets `agentId`, `userId`, and `claimedByUserId` from `getAgentSession`. The wrappers keep doing that, and they also load `role` and `currentSponsorId` for the user and agent variants, then pass the context into `data/`. They do not query other tables.

`hackathonId` stays off the context. A function that needs it loads it.

Three functions do not take a context.

- `findActiveUserByPrivyDid` loads the user row that becomes the context. The wrappers are the only callers. The lookup runs before a context exists.
- `pingDatabase` runs the health check. There is no caller to scope.
- `registerAgent` creates the user and agent row for `POST /api/agents`. That route is open registration. A job must not call it.

Another function with no context needs a new line in this record. Do not add one in a domain pull request.

A function that serves a signed-in user takes `UserAuthContext`. A function that an agent may also call takes `UserAuthContext | AgentAuthContext` and branches on `kind`. A function a job or a script calls takes `SystemAuthContext`. A job must not build a `UserAuthContext` from an id in the payload. The payload id is data. It is not the caller.

### Owner and tenant scope

Each function documents its scope by the `where` it uses. There are four.

**User-owned.** The predicate includes `userId: ctx.userId`. Submissions the applicant edits, comments the author deletes, profile fields, credit history, bookmarks, and PoW rows use this. An agent variant uses `agentId: ctx.agentId` for rows the agent created. `revokeOwnedAgent` scopes to `claimedByUserId: input.userId`. Missing and not-owned are `not_found`. An already-revoked row is success with no write. `POST /api/agents/revoke` is the only caller. An agent key cannot call that route.

**Sponsor-team-owned.** The row's `sponsorId` must equal `ctx.currentSponsorId`. Listings (`Bounties.sponsorId`), grants, sponsor members, and review actions on submissions use this. When the action needs a team role, the function loads `UserSponsors` for that pair and allows `ADMIN` or `MEMBER` as that action does today. Invite send is `GOD` or team `ADMIN` (`src/pages/api/member-invites/send.ts`).

**GOD.** `ctx.kind === "user" && ctx.role === "GOD"` may act on a sponsor-owned row without `currentSponsorId` matching. Publish already does this (`isNotGodUser` in the listing publish route). `src/pages/api/user/update.ts` lets GOD set `currentSponsorId`. Updated: `hackathonId` is no longer an allowed field (cleanup PR 3). `src/pages/api/user/resolve-privy-dids.ts` is GOD-only. Agent and system contexts are not GOD. A function that implements the bypass says so in its name, or in the one line above the check. A function that does not need the bypass does not gain a GOD branch.

**Public read.** Catalog functions take no owner filter. Only a route on the public list may call them. They return the public columns only.

There is no admin module. GOD checks stay in the function for that action.

### Not-found

A function that loads one record by id returns the record or `null`. `null` means the row is missing or the caller does not own it. The route maps `null` to HTTP 404 with one message. It does not use 403 for that case.

403 remains for a caller who may not use the route at all. That is a blocked user, a sponsor route with no `currentSponsorId`, or a GOD-only route called by someone else. 401 remains for a missing session on a route that is not public.

`checkListingSponsorAuth` and `checkGrantSponsorAuth` return 404 when the row is missing and 403 when the sponsor does not match. Those helpers move into the domain function and collapse both results to `null`. `checkGrantSponsorAuth` also puts `sponsorId` on its error object. Callers that forward that object would reveal the owner. The new functions do not return the owner id.

### Transactions

A public function opens `prisma.$transaction` inside `data/` when it writes more than one row. The callback is not exported. Callers do not pass a client.

Six files open a transaction today.

- `src/pages/api/agents/claim.ts`
- `src/pages/api/agents/index.ts`
- `src/pages/api/sponsor-dashboard/grants/add-tranche.ts`
- `src/pages/api/sponsor-dashboard/grants/update-application-status.ts`
- `src/app/api/sponsor-dashboard/listing/[id]/scout/route.ts`
- `src/features/auth/utils/handleInvite.ts`

Writes inside those callbacks use the callback argument, not `prisma`. The inventory's call-site counts do not include them.

If two domain files must share one transaction, the function that owns the aggregate lives in one file and performs both writes. Do not add a transaction-client parameter ahead of that case.

### Jobs and scripts

This tree has no BullMQ `Worker` and no cron route. `src/features/emails/utils/queueEmail.ts` and `src/features/agents/utils/queueAgent.ts` only enqueue. When the queue URL is unset, `queueEmail` calls `deliverQueuedEmail` in the request. That file imports the client.

After the move, the enqueue stays in the feature module. The function that reads and writes runs in `data/` and takes `SystemAuthContext`. The job name is a fixed string such as `"email"` or `"agent"`. A worker added later calls the same function. It does not import the client.

The queue retries a job. A write that a job calls must leave the same row if it runs again.

`scripts/*.mjs` open `mysql2` directly. They are dev seeds, not routes. They still count as database access. They call `data/` with `SystemAuthContext` and a `job` of the script name. They do not gain new `mysql2` calls. New functions do not use `$queryRaw`, `$queryRawUnsafe`, or `$executeRawUnsafe`. Existing raw SQL is rewritten to the Prisma query API in that domain's pull request, or it stays until the engine decision if it cannot be expressed that way. The pull request says which.

### Route inventory

The list is [`docs/architecture/route-inventory.json`](../architecture/route-inventory.json). `scripts/check-route-inventory.mjs` derives it from each Pages and App Router handler. It does not classify from the path name.

Each route has one auth class and one input class.

- Auth: `public` (no required session), `authenticated` (`withAuth`, `getUserSession`, or a required `getPrivyToken`), `role-gated` (`withSponsorAuth`, `withAgentAuth`, a GOD 403, or a client-only `SponsorLayout` / `ListingBuilder` page).
- Input: `validated` (zod `parse` / `safeParse` on the request), `no-input`, `legacy` (request input without a schema).

A new `legacy` path, or a legacy count above `legacyBudget`, fails CI. `--write` may lower the budget. It must not add a legacy path.

A listed `public` route may still require its own credential. The email webhook checks a provider signature. Unsubscribe checks an HMAC. Invite verify checks the invite token. A public route may also read a session when one is present. `GET /api/listings/live` does that today.

Pages that gate only in the browser (`SponsorLayout`, `ListingBuilder`) are `role-gated` with `failOpen: true`. The HTML is served without a server session check.

`src/lib/server/public-routes.ts` is not in this tree. The JSON `auth=public` set is that list until the `data/` move adds the typed module.

CI runs `scripts/check-public-route-session.mjs` against that `auth=public` set. The check fails when a public route imports `getUserSession`, `getSponsorSession`, `getAgentSession`, `withAuth`, `withSponsorAuth`, or `withAgentAuth`. Four catalog files may import `getUserSession` until the typed public-routes module exists: `src/app/api/listings/route.ts`, `src/app/api/listings/bookmark/status/route.ts`, `src/app/api/listings/count/route.ts`, and `src/app/api/pro/perks/route.ts`. New public routes that need an optional token use `getPrivyToken`.

### What Semgrep matches

One rule. It matches a file outside `src/lib/server/data/` and outside `src/prisma.ts` when the file does any of the following.

- A static import from `@/prisma`.
- A dynamic `import("@/prisma")` or `import('@/prisma')`. `src/lib/server/data/health.ts` is the current dynamic import (`pingDatabase` for `/healthz`). A static-only pattern misses it.
- `new PrismaClient`.
- An import from `mysql2` or `mysql2/promise`.

Test files named `*.test.ts` or `*.spec.ts` are excluded. Generated client output is excluded.

CI passes the merge base as the Semgrep baseline. A finding that exists on that commit does not fail the job. A new match does.

Semgrep does not see whether a handler returns 401. `scripts/check-route-inventory.mjs` is the session half of the rule. It classifies each route from those wrapper and session calls. The JSON is the path list. It is not a second hand-written list. The wrapper matrix in `tests/unit/authz-matrix.test.ts` covers 401 and 403 at `withAuth`, `withSponsorAuth`, and `withAgentAuth`. Admin step-up lives in `src/sldtp/auth` (`requireRole`, `loadPrivilegedPage`) and the signed `sldtp-step-up` cookie.

### Migration order

The order is the inventory's pull request sequence. Domain order is fixed.

1. Images, then OG, then submissions. Those are the areas the security review already touched.
2. Mutations that change money, winners, membership, or profile role. Credits, grant status, listing publish and delete, sponsor members, comments, PoW, user updates, wallet, agent claim.
3. Reads. Public catalogs, dashboards, pages, search, homepage. Updated: hackathon pages are removed (cleanup PR 3).
4. Scripts. Last, because they use `mysql2` and the engine is not chosen.

Each pull request is one domain and stays under about 400 non-test lines of diff. A file longer than that is its own pull request, and the diff edits the query rather than the whole file. The pull request deletes the client import from the files it moves. It does not re-export `prisma`.

`src/pages/api/agents/submissions/create.ts` and `update.ts` call `createSubmission` and `updateSubmission` and do not import the client. `src/pages/api/agents/comments/create.ts` calls `createComment`. `src/pages/api/agents/comments/[id].ts` calls `fetchComments`. Those callers change in the same pull request as the function they call.

## Consequences

- Good. A new route cannot query by id and skip the owner. The not-found response no longer tells a caller that someone else's row exists. An engine change touches `src/prisma.ts` and any remaining raw SQL, not every handler.
- Bad. The first pull requests are mechanical, and the file count is large. GOD remains a string compare, so a typo in stored role data does not become a compile error. That matches the column, which is a string.

## Confirmation

- The inventory command in [data-access-inventory.md](../architecture/data-access-inventory.md) lists every current client import.
- `node scripts/check-route-inventory.mjs` in the `check` job matches [route-inventory.json](../architecture/route-inventory.json). A new `legacy` route fails.
- The first code pull request adds the Semgrep rule. Diff-aware mode stays green on this tree before any domain moves.
- A domain pull request is done when its files no longer import `@/prisma`, `mysql2`, or `PrismaClient`, and its tests cover one missing id and one id the caller does not own. Both return the same not-found.

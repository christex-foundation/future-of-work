# ADR-0022: In-memory cache and rate limits when Upstash is unset

- Status: Accepted
- Date: 2026-11-30
- Deciders: CEO, via the CTO. The AUT-10 limiter exception was approved by the CTO the same day.
- Relates to: [ADR-0013](0013-no-queue-no-redis.md), [ADR-0006](0006-identity-with-privy-roles-in-sldtp.md), [PR #17](https://github.com/christex-foundation/future-of-work/pull/17)

Updated: grants removed (cleanup PR 2). Cleanup PR 5 turns payment recording back on. Wallet signing stays gated.

## Context and problem statement

`src/lib/redis.ts` throws at import when `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` is missing. Importing a rate limiter or a lock then stops `next build` and process start. Redis stays in the tree for launch, and the process has to boot when those variables are unset.

[ADR-0013](0013-no-queue-no-redis.md) still removes Redis, the queue, and the worker at the later strip. This decision is the launch exception while that code remains.

## Decision drivers

- The process boots with no Upstash variables
- A half-set pair is a misconfiguration and fails at startup
- A configured Upstash that errors keeps the current failure behaviour
- Callers of `redis` and the exported limiters stay as they are
- No new dependency

## Considered options

1. Keep the import throw until both variables are set
2. Use `@upstash/ratelimit` 2.0.6 `ephemeralCache` as the only store
3. One seam in `src/lib/redis.ts` that picks Upstash or an in-memory cache and fixed-window limiter (chosen)

Option 2 does not boot without Redis. `ephemeralCache` records identifiers that already exceeded a limit. `Ratelimit.fixedWindow`, which this app uses, still runs the count in Redis on every request that is not already blocked. `cachedFixedWindow` is marked experimental and still calls Redis on a cache miss.

## Decision outcome

Option 3. `resolveRedisMode` reads the two variables. An empty string is unset.

- Both set. The process constructs `@upstash/redis` and keeps `@upstash/ratelimit` with `analytics: true`. The limiter's existing 5 second timeout is unchanged.
- Neither set, and `APP_ENV` is `development`, `test`, or `preview`. The process logs one warning and uses an in-memory TTL map for `get`, `set` with `nx` and `ex`, and `del`. Rate limits use a clock-aligned fixed window with the same `limit`, `remaining`, `reset`, and `success` fields. The map holds at most 1,000 cache entries and 1,000 limiter windows. A full map drops the window that resets soonest. The CTO accepted that risk for launch on those slots. A caller who floods the map with new identifiers can evict a live counter on that instance, and the next request for the evicted identifier starts a new window. Counters are per process. They do not span serverless instances.
- Neither set, and `APP_ENV` is `staging` or `production`. Import throws. The message names both variables. Staging and production must use the shared Upstash store so a 60-per-minute limit holds across instances.
- One set. Import throws. The message names the missing variable.

When Upstash is configured and the REST call throws, the request does not fall back to memory.

Each limiter has `onUnavailable`. The default is `deny`. `checkAndApplyRateLimitApp` and `checkAndApplyRateLimitPages` answer HTTP 503 with `{ error: { code: 'rate_limit_unavailable', message: 'Service temporarily unavailable. Please try again shortly.' } }`. Support email, the agent limiters, AI generation, OG metadata, and every `withRedisLock` caller use `deny`. A lock whose `SET` throws raises `RedisUnavailableError`, and the route returns that same 503. A limiter that rejects answers HTTP 429 with `Retry-After` set to seconds until the window resets. A missing identifier uses the `unknown` bucket. The wrappers never answer HTTP 400.

The client address for a limiter is `clientIp` in `src/lib/client-ip.ts`. On Vercel (`VERCEL=1`) it is the first hop of `x-vercel-forwarded-for`, parsed as an IP. Vercel overwrites that header with the client address. The function does not read `x-real-ip` or `x-forwarded-for`. A missing or unusable header uses the single key `unknown`, so a client cannot mint a bucket per request. `TRUSTED_PROXY_IPS` is ignored.

Off Vercel, a forwarded header is trusted only when `TRUSTED_PROXY_IPS` lists one or more proxy addresses, separated by commas. `TRUSTED_PROXY_HEADER` chooses the header. Unset means `x-real-ip`. The other allowed value is `x-forwarded-for`. The value must be one address. A comma-separated list is ignored, so the client cannot pick a hop. The proxy replaces that header with the client address and does not append the inbound value. An IPv4-mapped socket such as `::ffff:127.0.0.1` matches the listed `127.0.0.1`.

A Pages route uses the header only when `req.socket.remoteAddress` is in the list. Any other peer keeps the socket address, including when the headers are forged. An App Router route has no socket address. `GET /api/og/get` passes `socketAddress: undefined`. When the list is set, that route uses the proxy header. This is safe only when the process accepts connections from the proxy and from nobody else. On a Docker network, publish the proxy and do not publish the app port.

Unset, empty, or unusable `TRUSTED_PROXY_IPS`, and any other `TRUSTED_PROXY_HEADER`, do not trust forwarded headers. The key is then the socket address, or `unknown` when there is no socket. `warnIfClientIpHeadersUntrusted` logs one warning per process.

Amended 2026-12-01. The previous text left every off-Vercel caller on one key and said trusted-proxy configuration had to come first. This is that configuration.

Amended 2026-12-08. Staging and production require both Upstash variables at import. The in-memory fallback stays for development, test, and preview. On Vercel the key is the first `x-vercel-forwarded-for` hop only. A spoofed `x-real-ip` does not change the bucket.

Amended 2026-12-11. The OG metadata limiter uses `deny`. A reject is 429 with `Retry-After`. A missing identifier uses the `unknown` bucket. The wrappers do not answer 400.

The in-memory slots are `MEMORY_APP_ENVS` in `src/lib/redis.ts`: `development`, `test`, and `preview`.

`src/instrumentation.ts` imports that module on Node server start so the Redis warning is at boot, and calls `warnIfClientIpHeadersUntrusted` so the proxy warning is at boot too. Locks in `src/lib/with-redis-lock.ts` and the limiters in `src/lib/ratelimit.ts` keep their call sites.

When `REDIS_URL` is unset, or `APP_ENV` is not `production`, `queueEmail` does not construct ioredis or BullMQ. It calls `sendEmail` from the request, with a 5 second abort. Each live send is logged with the user id and the email type, never the address. A timeout or send error uses the same fields, and the caller's request still succeeds. The inline path has no limiter of its own. That is accepted for launch, because every caller needs a session. The worker that renders these types is not in this repository, so the inline message names the type and the record id. When `AGENT_REDIS_URL` is unset, `queueAgent` does not enqueue and logs one line per skipped job. When either URL is set, that queue is constructed on first use and the previous enqueue path stays.

Mail goes through `sendEmail` in `src/features/emails/utils/resend.ts`. Live send runs only when `APP_ENV` is `production`. Any other value, including unset, logs `template` and returns captured. That log line never includes the address, recipient domain, or body. `getResend` does not construct a client outside production, and does not construct one in production when `RESEND_API_KEY` is unset or empty. Inline `queueEmail` still resolves. The manual welcome, member invite, and support routes treat captured as success. A production skip or provider error keeps the same failure responses those routes already used.

### Revisit when Redis is restored

Set both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, then redeploy. Existing locks and limiters use Upstash again. No caller change. A development, test, or preview process that still has neither variable stays on the in-memory path. Staging and production throw instead.

## AUT-10 limiter exception

This note is forward-looking. The step-up implementation stays on open [PR #17](https://github.com/christex-foundation/future-of-work/pull/17). That pull request adds the admin email step-up. `POST /api/me/step-up/init` allows 5 requests per 15 minutes per `privyDid`.

That init limiter will use this seam. When the two Upstash variables are unset, the limit is the in-memory fixed window. When Upstash is configured and the call errors, the init is denied. Each init call is logged with the `privyDid`, so the same id on more than one instance shows up in the logs. The in-memory counter itself is still per process.

Revisit this exception when Redis is restored. After both variables are set, the init count is shared. The `privyDid` log stays.

## Cross-instance guarantees

An in-memory lock lives in one process. A second instance can take the same lock at the same time. A write that changes money or verification state uses a database compare-and-set, or the route stays off until that compare-and-set exists.

The Redis lock stays on the live routes. It cuts duplicate work on one instance. The database predicate is the guarantee that holds across instances.

| Route                                                 | Decision                                                                                            | Reason                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST grant tranche request                            | 503 `feature_disabled`                                                                              | The handler creates a tranche and can sync a payment. The lock does not span instances.                                                                                                                                                                                 |
| Grant tranche status update                           | 503 `feature_disabled`                                                                              | The handler approves or rejects a tranche and can record a payment. The lock does not span instances.                                                                                                                                                                   |
| Submission KYC verify                                 | 503 `feature_disabled`                                                                              | The handler writes Sumsub verification and can start a payout. NIN replaces Sumsub after launch.                                                                                                                                                                        |
| Grant-application KYC verify                          | 503 `feature_disabled`                                                                              | The handler writes verification and can create the first tranche.                                                                                                                                                                                                       |
| Crypto and payout handlers, including `createPayment` | 503 `feature_disabled` on the handler                                                               | `POST /api/wallet/create-signed-transaction`, submission `add-payment`, `verify-external-payment`, and grant `add-tranche` return 503. Solana and Jupiter code stays in place. `createPayment` returns without writing, so announce and claim keep their own responses. |
| Agent claim                                           | Stays live. Update where the agent is unclaimed. 0 rows returns 409.                                | One claim can succeed. The update matches `claimedByUserId` null.                                                                                                                                                                                                       |
| Grant-application status change                       | Stays live. `updateMany` where `applicationStatus` equals the status just read. 0 rows returns 409. | Two decisions cannot both commit. A row whose status changed matches nothing, and the batch rolls back. `checkAndUpdateKYCStatus` returns before `createTranche` while that gate is on.                                                                                 |
| Grant ship progress                                   | Stays live. `updateMany` where `applicationStatus` equals the status just read. 0 rows returns 409. | Completing a grant changes application status. The update matches the Approved status that was read.                                                                                                                                                                    |
| Announce winners                                      | Stays live. Update where `isWinnersAnnounced` is false. 0 rows returns 409.                         | One announcement can succeed. The route already updates with that predicate.                                                                                                                                                                                            |
| Announce `rewardInUSD`                                | Reviewed. Left unchanged.                                                                           | The write is after the `isWinnersAnnounced` update. That update returns 409 when it matches 0 rows, so a losing announcement does not reach the reward write.                                                                                                           |
| Toggle winner                                         | Reviewed. Left unchanged.                                                                           | `toggle-winner` sets `isWinner` and listing reward fields. It does not pay and it does not change verification.                                                                                                                                                         |

### Consequences

- Good: development, test, and preview still boot without Upstash. Staging and production share limiter counts across instances.
- Bad: in-memory limits and caches on development, test, and preview are per process. A lock on one instance does not block another. A restarted instance starts from an empty map.

### Confirmation

`src/lib/redis.test.ts` covers both variables set, neither set, only one set, and a throw when `APP_ENV` is staging or production with neither set. `src/lib/memory-rate-limit.test.ts` covers the fixed window and a shared store. `src/lib/client-ip.test.ts` covers the first hop and a spoofed `x-real-ip`. `tests/unit/og-get-rate-limit.test.ts` covers the 61st request.

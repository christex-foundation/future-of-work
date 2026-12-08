# ADR-0027: Sentry on the EU ingest, server only

- Status: Accepted
- Date: 2026-12-01
- Deciders: CTO (readiness criterion R-04)
- Relates to: [ADR-0023](0023-baseline-security-headers.md), [deployment](../architecture/deployment.md)

## Amendment (Exit Bar P2, PLT-25)

Browser errors do not load `@sentry/nextjs`. `src/instrumentation-client.ts` installs `installClientErrorBeacon`. That reporter sends uncaught errors and unhandled rejections to `POST /api/client-error` with `navigator.sendBeacon`, or `fetch` with `keepalive` when sendBeacon is missing or returns false. The route is public, schema-validated, size-capped, rate-limited, and returns 204 with `Cache-Control: no-store`. It logs through `src/lib/server/log` and does not call Sentry.

`beforeSend` still runs `scrubSentryEvent`. `beforeBreadcrumb` runs `scrubSentryBreadcrumb`. Both drop cookies and auth headers, clear `user.email` and `user.ip_address`, mask emails, tokens, and `0x` wallet addresses with `maskLogString`, and strip query strings from URLs. `request.query_string` is dropped.

## Context and problem statement

Readiness criterion R-04 asks for error reporting in the EU, without sending cookies, auth headers, IP addresses, or email addresses. The build has to pass when the DSN is unset. CI must not need a token to upload source maps.

## Decision drivers

- Events go to `ingest.de.sentry.io` or they do not go out
- No report when `SENTRY_DSN` is unset
- No browser SDK, so the Content Security Policy stays unchanged
- No source-map upload in this change

## Considered options

1. `@sentry/nextjs` in the browser and on the server, wrapped with `withSentryConfig`
2. Server-only `@sentry/nextjs`, initialized only for an EU DSN (chosen)
3. No error tracker

## Decision outcome

Option 2.

`src/lib/sentry-server.ts` calls `Sentry.init` only when `SENTRY_DSN` is a URL whose host is `ingest.de.sentry.io` or a subdomain of that host. `@sentry/nextjs` 11 has no `sendDefaultPii` option. The same switch is `dataCollection`, and this init turns off user info, cookies, HTTP headers, HTTP bodies, query parameters, and stack-frame variables. `environment` is `APP_ENV`. `release` is `GIT_SHA` when that variable is non-empty. `tracesSampleRate` is `0.01`.

`beforeSend` runs `scrubSentryEvent`. `beforeBreadcrumb` runs `scrubSentryBreadcrumb`. Those functions delete cookies, `Authorization`, `Cookie`, `Proxy-Authorization`, `Set-Cookie`, `X-Api-Key`, `X-Forwarded-For`, `X-Real-Ip`, and `X-Vercel-Forwarded-For`. They clear `user.email` and `user.ip_address`, drop `request.query_string`, and strip query strings from URLs. Messages and other string fields go through `maskLogString` and `maskLogValue` in `src/lib/server/log/log-mask.ts`, the same mask the logger uses.

`src/instrumentation.ts` calls this from `register` on the Node.js runtime. The Edge runtime returns before that import. `onRequestError` returns without loading `@sentry/nextjs` when the DSN is missing or not an EU host.

`next.config.ts` does not call `withSentryConfig`. Source maps are not uploaded. A later change can add that upload. It needs an auth token that this build does not have.

The browser bundle does not import Sentry. `src/lib/security-headers.ts` does not gain a Sentry host.

### Consequences

- Good: an unset DSN does not open a connection. A US DSN does not send events.
- Bad: browser errors are not Sentry events. They are server log lines from `POST /api/client-error`. Stack traces in Sentry are minified until source maps are uploaded.

### Confirmation

Unit tests check the EU host gate, the scrubber (emails, tokens, cookies, auth headers, wallets, query strings), the sample rate, and that `initSentryServer` does not call `fetch` when the DSN is unset or is not an EU host. Beacon and `POST /api/client-error` tests cover sendBeacon, the fetch fallback, 204 no-store, the size cap, and the rate limit.

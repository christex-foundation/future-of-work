# ADR-0026: JSON logs and a request id

- Status: Accepted
- Date: 2026-12-01
- Deciders: CTO readiness criterion R-04
- Relates to: [ADR-0021](0021-app-env-helper.md), [ADR-0024](0024-cloud-first-hosting-portable-docker.md), [deployment](../architecture/deployment.md)

## Amendment (2026-12-05)

The timestamp field is `time`. It was `ts`. Exit Bar H9. `scripts/check-log-schema.mjs` fails the build if the writer uses `ts` or drops a required field.

## Context and problem statement

Server code logged through `tslog` pretty-printing and through `console`. Those lines did not share a request id, and some of them included an email address, a name, or the client IP used as a rate-limit key. ADR-0024 left JSON request logs as a follow-up. Readiness criterion R-04 asks for structured logs without that personal data.

## Decision drivers

- One JSON object per event, so a collector can parse stdout
- The same request id on the response and in the log line
- No Node built-in in a module that the browser or the Edge bundle loads
- No new logging dependency

## Considered options

1. Keep `tslog` and turn on its JSON mode
2. Add `pino`
3. Replace `tslog` with a small writer (chosen). The writer now lives in `src/lib/server/log/logger.ts`.

## Decision outcome

Option 3.

`logger.debug`, `logger.info`, `logger.warn`, and `logger.error` each write one JSON line. `debug` and `info` go to stdout. `warn` and `error` go to stderr. The fields are `time`, `level`, `msg`, `requestId`, and `env`. `env` is `APP_ENV`, or `unset` when that variable is empty. `sha` is added only when `GIT_SHA` is non-empty. The writer does not call `getAppEnv()`, because that throws when `APP_ENV` is missing and must not run in the browser.

`src/proxy.ts` is the Next.js 16 proxy. It runs on the Node.js runtime. The file does not set `runtime`, and it does not import a Node built-in. It accepts `x-request-id` when the value is 8 to 128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_`, and `-`. Any other value is replaced with `crypto.randomUUID()`. The chosen value is set on the request that the route sees and on the response.

The proxy does not share memory with the route. App Router code reads the header from Next's internal store `next/dist/server/app-render/work-unit-async-storage.external`. That module is not a public API. If a Next upgrade moves or changes it, the read fails and the log field is `requestId: null`. `src/lib/request-context-next.test.ts` is the test that fails when that upgrade breaks the read. The reader is installed from `src/instrumentation.ts` on the Node runtime only. That install runs after Next has set `globalThis.AsyncLocalStorage`, so it does not replace Next's store with an empty one. Pages handlers that use `withAuth`, `withSponsorAuth`, or `withAgentAuth` call `enterRequestId` with that header. `POST /api/email/manual/support` does that too. The id stays on that connection, including across `await`. A log outside those paths has `requestId` null. The response still has the header.

Before a line is written, the message is masked. Emails, E.164 phone numbers, `0x` wallet addresses, bearer tokens, JWTs, and IP addresses are replaced. Object fields named email, phone, wallet, name, username, token, authorization, cookie, or ip are replaced with `[redacted]`. `checkAndApplyRateLimitApp` and `checkAndApplyRateLimitPages` log the route name and the limiter result. They do not log the identifier. That identifier is the client IP for `GET /api/og/get` and for the support form.

`tslog` is removed. The writer and the mask now live in `src/lib/server/log/`. Call sites import them from `@/lib/server/log`.

### Consequences

- Good: log lines are one shape, and the client IP is not in the rate-limit line.
- Bad: a Pages route that does not use the auth wrappers, and is not the support form, logs `requestId` null until it binds the header. Names that are not labeled as `name` or `username` are not detected by the mask.

### Confirmation

Unit tests cover the token parser, the JSON line, the mask, the proxy response header, and the App Router request-store read. The rate-limit tests and the support-email log test assert that the client IP and the email address are absent.

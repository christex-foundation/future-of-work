<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0045: Staging mail capture in resend_logs

- Status: Accepted
- Date: 2026-12-08
- Deciders: CTO (R0 Playwright on the develop deployment)
- Relates to: [ADR-0021](0021-app-env-helper.md), [ADR-0022](0022-redis-optional-in-memory-fallback.md)

## Context and problem statement

`sendEmail` already skips the provider unless `APP_ENV` is exactly `production`. The capture path logged the template name and dropped the body. Journey tests J3 (sponsor invite) and J11 (email plus signed unsubscribe) need the recipient, subject, body, and links from the develop deployment, and no real mail may leave that deployment.

## Decision drivers

- No new service
- Impossible to enable in production
- Playwright can read one captured message by recipient
- Keep Resend coupling as it is

## Considered options

1. **Write the rendered message to `resend_logs` and read it from `GET /api/email/captured` (chosen).** Add optional `body` and `template` columns. Rows use `status = captured`. The read route is on the public-route list and requires header `x-mail-capture-secret` matching `MAIL_CAPTURE_SECRET`.
2. A new `captured_mail` table. Same endpoint. Extra schema for one writer.
3. An inbox service (Mailpit, Mailhog, or similar). New running service. Stop and propose it instead of building.

## Decision outcome

Option 1.

Live send stays `APP_ENV === production`. Capture persist and the read route run only when `MAIL_CAPTURE` is exactly `true`, `MAIL_CAPTURE_SECRET` is non-empty, and `APP_ENV` is not `production`. `src/lib/env.ts` throws at boot if production has either variable set, or if `MAIL_CAPTURE=true` without the secret. The read route returns 404 when capture is off, the secret is wrong, or `APP_ENV` is production.

The route does not import the Prisma client. Inserts and reads go through `src/lib/server/data/captured-mail.ts`. React bodies are walked into HTML in this process. That avoids `react-dom/server`, which Next's App Router rejects. Links are hrefs and bare `http(s)` URLs in that body. Logs still name the template only.

`MAIL_CAPTURE` and `MAIL_CAPTURE_SECRET` are optional in development, staging, and preview, and forbidden in production.

### Consequences

- Good: Playwright reads hrefs from the captured body, including the invite link in the team-invite template. Production cannot boot with the flag or secret set.
- Bad: `resend_logs` holds full bodies on staging when the flag is on. Bounce webhook rows share the table. Production never writes `status = captured`.

### Confirmation

`src/lib/mail-capture.test.ts`, `src/features/emails/utils/send-email.test.ts`, `src/lib/env.test.ts`, and `tests/unit/email-captured.test.ts`. Boot refusal lives in `src/lib/env.ts`. `env-matrix` forbids both names in production.

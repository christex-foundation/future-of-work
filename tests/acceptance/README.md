<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Acceptance suite

Playwright on Chromium. This is the project's single acceptance suite. It lives under `tests/acceptance` and runs against a deployed develop, `https://cf-future-of-work.vercel.app` by default. It starts no server and reads no database. Fixtures come from the synthetic seed ([docs/dev-staging-data.md](../../docs/dev-staging-data.md)).

## Criterion IDs

Every test title carries the board boxes it proves, in the form `[AC:#<issue>/<ID>]`. IDs are exactly the `id` column on the board (exit-bar `H11`, `S6`, `P14`; local `I242-1`, `I236-8`, `OFL-01a`). Identity is the pair (issue number, ID): `S4` on #114 is not `S4` on #115. CI later parses the JSON and JUnit reporters (full titles) to tick those boxes. Bare `[AC:ID]` titles are unscoped and ignored.

```ts
test('[AC:#121/G2][AC:#120/S7] security headers are present on every page', ...)
```

Build titles with `ac()` / `journey()` from `support/ac.ts`. `journey(0)` emits `[AC:#242/I242-4]`; `journey(1)` emits `[AC:#242/I242-5]` (J1); `journey(13)` emits `[AC:#242/I242-17]`. I242-1 and G5 are roll-ups of every journey and are not stamped on a single test. A test that covers several criteria concatenates markers. Journey tags `@J1`–`@J13` and `@public` stay on the Playwright `tag` option so `pnpm e2e -g @public` still works. There is no `@AC-` tag scheme.

## Quarantine

A test title may include `[quarantine #<issue>]`, where `<issue>` is the GitHub issue that tracks why the test is quarantined. Build it with `quarantine(issue)` from `support/ac.ts`.

The test still runs. JSON and JUnit keep the full title, including the marker and every `[AC:#N/ID]`.

The ticking job must not tick any `[AC:#N/ID]` on a title that also carries `[quarantine #<issue>]`, even when the test passed. A skipped or failed quarantined test also does not tick those IDs.

A `[quarantine]` marker with no positive issue number fails the run. The Playwright quarantine reporter and `tests/acceptance/ci/quarantine.test.ts` both check this. Retries stay at 0 in Playwright and Vitest. A flaky test is not retried until it passes.

## Run

```bash
pnpm exec playwright install chromium
pnpm e2e                                # everything reachable
pnpm acceptance                         # same command
pnpm e2e -g @public                     # no Privy login needed
pnpm e2e tests/acceptance/specs/security-headers.spec.ts
```

`E2E_BASE_URL` points the run at another host. The run refuses any host that is not on the list in `tests/acceptance/support/env.ts`, any host listed in `PRODUCTION_HOST`, and any non-https origin that is not localhost. Add a preview host for one run with `E2E_ALLOW_HOSTS`. The protection-bypass header is sent only over https.

Reporters write `test-results/report.json` and `test-results/junit.xml` with the full titles. Pull-request CI (`.github/workflows/acceptance.yml`) uploads those as artifact `acceptance-report` (1-day retention) and does not fail the required `ci` check. It does not run on `develop` and never receives secrets.

The develop staging run is `.github/workflows/tick.yml` only. It points Playwright at `vars.STAGING_URL`, injects the signed-in secrets, and uploads the same two files as artifact `develop-acceptance-report` with 14-day retention. That name is the baseline a later regression gate compares against.

Non-browser wrappers under `tests/acceptance/ci` run in `pnpm test` (the `check` job). Vitest writes `test-results/unit-junit.xml` and `test-results/unit-report.json` (artifact `ci-unit-report`). `pnpm test:db` writes `test-results/db-junit.xml` and `test-results/db-report.json` (artifact `ci-db-report`). Tick may use those ci JUnit files only to untick a box. Only `tests/acceptance` results may tick. Untested boxes and `(manual: …)` lines are not rewritten. Missing, empty, or zero-test acceptance JUnit or `report.json` fails closed with no issue writes.

## Environment variables

Names only. Never commit values.

| Name | Used for |
| --- | --- |
| `E2E_BASE_URL` | Target. Defaults to the develop URL above. |
| `E2E_ALLOW_HOSTS` | Extra non-production hosts, comma separated. A host listed in `PRODUCTION_HOST` is refused even if it appears here or on the built-in list. |
| `PRODUCTION_HOST` | Production hostnames, comma separated. The run refuses these. |
| `E2E_REQUIRE_AUTH` | `1` makes a missing Privy login fail the test instead of skipping it with a `blocked:` reason. |
| `PRIVY_TEST_TALENT_EMAIL` | Talent login. Must be linked to `qa-talent-1` in the seed. |
| `PRIVY_TEST_BUSINESS_EMAIL` | Business login. Must be linked to `qa-sponsor-alpha`. |
| `PRIVY_TEST_ADMIN_EMAIL` | Admin login. Must be linked to `qa-admin`. |
| `PRIVY_TEST_TALENT_OTP` | Talent OTP. Falls back to `PRIVY_TEST_OTP`. |
| `PRIVY_TEST_BUSINESS_OTP` | Business OTP. Falls back to `PRIVY_TEST_OTP`. |
| `PRIVY_TEST_ADMIN_OTP` | Admin OTP. Falls back to `PRIVY_TEST_OTP`. |
| `PRIVY_TEST_OTP` | Shared OTP fallback when a role-specific OTP is unset. |
| `MAIL_CAPTURE_SECRET` | Secret for `GET /api/email/captured` (I255-2). |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Only when the target has deployment protection. |

Link the seeded users to the Privy test accounts with `SEED_TALENT_SUBJECT`, `SEED_SPONSOR_SUBJECT` and `SEED_ADMIN_SUBJECT` when the seed runs. The seed workflow unsets them. See the seed doc.

## Layout

- `specs/jNN-*.spec.ts` is one journey. A test tagged `@public` needs no login.
- `specs/security-headers.spec.ts` is S7, P12 and G2 on a page, an API route and a static asset. Enforced CSP is exactly `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, and `form-action 'self'`; script, worker, and manifest policy is `Content-Security-Policy-Report-Only`.
- Other `specs/*.spec.ts` files cover exit-bar rows that are observable on the deployed host or in this repository (S5, S6, P9, P14, H1–H5, H9, H11, H14, A1, A6, A7, A11, G9, OFL-01a/b, I241-3, I255, I256). Performance first-view and lab specs (P4–P8, P15) are paused. G9 smoke is public-only; Privy UI sign-in and email-OTP specs are removed.
- `ci/*.test.ts` is the non-browser project. It reads repo files and CI config and runs in `pnpm test`, not against staging.
- `support/env.ts` reads variables and guards the host. `support/session.ts` signs in once per role and host, and reuses the state for 25 minutes when it still holds a usable `privy-token`. `support/fixtures.ts` gives `talentPage`, `businessPage` and `adminPage`. `support/data.ts` holds the seed slugs and ids. `support/ac.ts` builds the `[AC:#N/ID]` title prefix from unique board IDs, or from an issue-scoped argument (`ac('#115/S4')`) when QA maps a duplicate ID, `journey(n)` for `#242/I242-N`, and the `[quarantine #<issue>]` marker. `scripts/parse-ac.ts` is the only `[AC:#N/ID]` parser. `support/quarantine.ts` uses it: `tickableAcIds(title)` is empty when the title is quarantined.
- A criterion that needs a fixture that does not exist yet `test.skip`s with a reason that names the missing prerequisite. It does not pass.
- J8 payout skips with `not in R0 scope: fee-payer is post-launch (Exit Bar G7)`. They are not `fixme` and not `blocked`. The token list, visitor 401s, signed-in wallet routes, and 503 `feature_disabled` on `/api/wallet/create-signed-transaction` still run. That 503 is I241-3.

Assertions are the real acceptance bar. A fail on today's develop is expected when the feature is not built yet.

## What the tests write

Synthetic rows only: a proof of work, comments, a listing, an agent, an invite to an `example.com` address, and a payment record with a `qa-e2e-` reference. Nothing is deleted.

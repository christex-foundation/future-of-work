<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# End-to-end journeys

Playwright on Chromium. The journeys J1 to J13 run against a deployed develop, `https://cf-future-of-work.vercel.app` by default. They start no server and read no database. Fixtures come from the synthetic seed ([docs/dev-staging-data.md](../../docs/dev-staging-data.md)).

## Run

```bash
pnpm exec playwright install chromium
pnpm e2e                          # everything reachable
pnpm e2e -g @public               # no Privy login needed
pnpm e2e tests/e2e/specs/security-headers.spec.ts
```

`E2E_BASE_URL` points the run at another host. The run refuses any host that is not on the list in `tests/e2e/support/env.ts`, any host listed in `PRODUCTION_HOST`, and any non-https origin that is not localhost. Add a preview host for one run with `E2E_ALLOW_HOSTS`. The protection-bypass header is sent only over https.

## Environment variables

Names only. Never commit values.

| Name | Used for |
| --- | --- |
| `E2E_BASE_URL` | Target. Defaults to the develop URL above. |
| `E2E_ALLOW_HOSTS` | Extra non-production hosts, comma separated. A host listed in `PRODUCTION_HOST` is refused even if it appears here or on the built-in list. |
| `PRODUCTION_HOST` | Production hostnames, comma separated. The run refuses these. |
| `E2E_REQUIRE_AUTH` | `1` makes a missing Privy login fail the test instead of skipping it with a `blocked:` reason. |
| `PRIVY_TEST_OTP` | The fixed code of the Privy test accounts. |
| `PRIVY_TEST_TALENT_EMAIL` | Talent login. Must be linked to `qa-talent-1` in the seed. |
| `PRIVY_TEST_BUSINESS_EMAIL` | Business login. Must be linked to `qa-sponsor-alpha`. |
| `PRIVY_TEST_ADMIN_EMAIL` | Admin login. Must be linked to `qa-admin`. |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Only when the target has deployment protection. |

Link the seeded users to the Privy test accounts with `SEED_TALENT_SUBJECT`, `SEED_SPONSOR_SUBJECT` and `SEED_ADMIN_SUBJECT` when the seed runs. The seed workflow unsets them. See the seed doc.

## Layout

- `specs/jNN-*.spec.ts` is one journey. A test tagged `@public` needs no login.
- `specs/security-headers.spec.ts` is the single header check: security headers, CSP, CORS, cache classes, function region and staging identity on a page, an API route and a static asset.
- `support/env.ts` reads variables and guards the host. `support/session.ts` signs in once per role and host, and reuses the state for 25 minutes when it still holds a usable `privy-token`. `support/fixtures.ts` gives `talentPage`, `businessPage` and `adminPage`. `support/data.ts` holds the seed slugs.
- `test.fixme` marks a criterion that has no fixture or no route yet. The reason is in the comment above it.
- J8 payout and signing skip with `not in R0 scope: fee-payer is post-launch (Exit Bar G7)`. They are not `fixme` and not `blocked`. The token list, visitor 401s, signed-in wallet routes, and 503 `feature_disabled` on `/api/wallet/create-signed-transaction` still run. That 503 is the checkable proof that staging has no live fee-payer.

## What the tests write

Synthetic rows only: a proof of work, comments, a listing, an agent, an invite to an `example.com` address, and a payment record with a `qa-e2e-` reference. Nothing is deleted.

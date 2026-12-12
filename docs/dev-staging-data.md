# Load synthetic QA data

Use this after migrations on an empty local or staging database. The seed is the R0 data step for journeys J1 through J13.

## What you get

The seed upserts synthetic rows only. Emails use `example.com` unless a Privy test email env var is set. Slugs and usernames start with `qa-`. There are no real people or organisations.

| Fixture | Key | Journey |
| --- | --- | --- |
| QA Sponsor Alpha and QA Sponsor Beta, both verified, each with its own listings | `qa-sponsor-alpha`, `qa-sponsor-beta` | J3 isolation |
| `qa-sponsor-alpha@example.com` is a member of both businesses | `UserSponsors` for Alpha and Beta | J3 business switch |
| QA Sponsor Pending, `isVerified` false, one member, no listings | `qa-sponsor-pending` | J4 unpublished until approved |
| Three talent users. `qa-talent-1` holds referral code `qarefer` and a public devnet wallet. `qa-talent-2` has `referredById` set to that user | `referralCode`, `referredById`, `walletAddress` | J9, J13 |
| `qa-talent-3` has three `CreditLedger` `SUBMISSION` rows of `change` `-1` for the current UTC month | `qa-talent-3@example.com` | J6 out of credits |
| Admin (`role` `GOD`) on QA Sponsor Alpha | `qa-admin@example.com` | J1, admin paths |
| Ten listings, two templates, USDC token, three comments, five submissions | slugs `qa-open-bounty` and the rest | J4 to J8, J12, J13 |

Listings and filled talent profiles use the app skill shape (`Frontend` / `React`) so Development and Frontend filters match. Projects have eligibility questions. Every listing has a synthetic `pocSocials` email. Sponsor members have `telegram`, and sponsors have `entityName`. The winners-announced bounty stays `status` `OPEN` and `isWinnersAnnounced` true, so the dashboard shows Payment Pending.

Stable listing ids use the seed `ID` map (`00000000-0000-4000-a000-` plus 12 hex digits):

| Fixture | Slug | Id | Journey |
| --- | --- | --- | --- |
| Open paid task on Alpha | `qa-open-bounty` | `00000000-0000-4000-a000-000000000040` | J4–J6 |
| Open project on Alpha | `qa-open-project` | `00000000-0000-4000-a000-000000000041` | J5 |
| Winners already announced on Alpha | `qa-winners-bounty` | `00000000-0000-4000-a000-000000000042` | J7, J13 |
| Draft on Alpha | `qa-draft-bounty` | `00000000-0000-4000-a000-000000000043` | J4 |
| Open paid task on Beta | `qa-open-bounty-beta` | `00000000-0000-4000-a000-000000000044` | J3 |
| Open project on Beta | `qa-open-project-beta` | `00000000-0000-4000-a000-000000000045` | J3 |
| Closed paid task, two pending submissions, winners not picked | `qa-winners-pending` | `00000000-0000-4000-a000-000000000046` | J7 I242-11 |
| Published 300-character title on Alpha | `qa-share-card-long-title` | `00000000-0000-4000-a000-000000000047` | J12 I274-5 |
| Published Arabic-plus-Krio title on Alpha | `qa-share-card-non-latin` | `00000000-0000-4000-a000-000000000048` | J12 I274-5 |
| Winners announced project on Alpha, paid in two tranches | `qa-paid-project` | `00000000-0000-4000-a000-000000000049` | J13 I242-17, I109-7 |

`qa-winners-pending` is published on Alpha, `status` `OPEN`, deadline in the past, `isWinnersAnnounced` false. Submissions `00000000-0000-4000-a000-000000000072` (`qa-talent-1`) and `00000000-0000-4000-a000-000000000073` (`qa-talent-2`) start Pending with no winner position. Announcing that listing is one-shot. Every seed run resets it: winner positions and announced flags, winner-announcement comments, captured winner mail (`resend_logs` / `email_logs` for this listing id), and credit or referral rows announce wrote for those submissions.

`qa-share-card-long-title` has a title of exactly 300 characters. `qa-share-card-non-latin` has title `مهمة مدفوعة: Mek wi tek di wok kam`.

`qa-paid-project` is published on Alpha, type `project`, winners announced, reward `{'1': 800}`. Submission `00000000-0000-4000-a000-000000000074` (`qa-talent-1`, position 1, reward 800) starts Approved and unpaid. Payment recording is append-only, so every seed run resets payment state on that submission and on `qa-winners-bounty` winner `00000000-0000-4000-a000-000000000070`: `isPaid` false, `paymentDetails` null, `paymentSynced` false. The USDC token row uses the public devnet mint below.

A second run with the same env converges to the same rows. Credit debit rows keep the same ids and move `effectiveMonth` to the current UTC month.

## Command

Apply migrations first:

```bash
pnpm exec prisma generate
pnpm exec prisma migrate deploy
```

Then load the seed:

```bash
SEED_ALLOW=staging pnpm db:seed
```

`pnpm db:seed` runs `prisma db seed`, which runs `tsx prisma/seed.ts` from `prisma.config.ts`.

You should see one log line per subject env var, then a JSON object of row counts.

## Safety

The seed exits without writing when any of these is true:

- `SEED_ALLOW` is not the exact value `staging` after trim. `STAGING` does not match.
- `NODE_ENV`, `VERCEL_ENV`, or `APP_ENV` is `production` after trim, in any case
- `PRODUCTION_DATABASE_URL` is set and a host on `DATABASE_URL` matches a host on that URL after stripping a `-pooler` suffix and ignoring letter case. Query `host` and `hostname` values count.
- `PRODUCTION_DATABASE_URL` is unset and `DATABASE_URL` fails `assertStagingDatabaseUrl` with `STAGING_NEON_ENDPOINT`

The guard reads `DATABASE_URL` only. That is the URL the Prisma client uses. `DATABASE_URL_UNPOOLED` is ignored.

When `PRODUCTION_DATABASE_URL` is unset, set `STAGING_NEON_ENDPOINT` so it matches the `DATABASE_URL` host. For local Postgres, use the host from `DATABASE_URL`, such as `127.0.0.1`. The match rule is the same as [assert-staging-database-url](../scripts/assert-staging-database-url.mjs): the host equals that value, or starts with that value plus a dot.

Do not set `SEED_ALLOW=staging` in a production environment.

## Login subjects

The seed does not call an auth vendor. Optional env vars fill the User column that currently stores the login subject:

| Env var                | Seed user                      |
| ---------------------- | ------------------------------ |
| `SEED_TALENT_SUBJECT`  | `qa-talent-1@example.com`      |
| `SEED_SPONSOR_SUBJECT` | `qa-sponsor-alpha@example.com` |
| `SEED_ADMIN_SUBJECT`   | `qa-admin@example.com`         |

When a var is unset, that user is created unlinked with a synthetic `seed:<key>` subject. Never commit the values. Change the mapping in `prisma/seed.ts` (`AUTH_SUBJECT_FIELD`) if the column name changes.

## Login emails

Optional env vars override the example.com emails on the three linked seed users so `/api/user` matches the Privy test login:

| Env var                     | Seed user          |
| --------------------------- | ------------------ |
| `PRIVY_TEST_TALENT_EMAIL`   | `qa-talent-1`      |
| `PRIVY_TEST_BUSINESS_EMAIL` | `qa-sponsor-alpha` |
| `PRIVY_TEST_ADMIN_EMAIL`    | `qa-admin`         |

Unset or blank values keep `{key}@example.com`. Set values are trimmed and lower-cased. Never commit the values. Other seed users always keep their example.com emails.

## Seed staging from Actions

Open the Actions tab and run `.github/workflows/seed-staging.yml`. It does not run on a push, a pull request, or a schedule.

Select the `develop` branch. The job fails on any other ref.

Set the input `confirm` to `seed-staging`. The job fails on any other value.

The job uses the GitHub Environment `staging`. Set the secret `STAGING_DATABASE_URL_UNPOOLED` to the unpooled staging database URL. Set the variable `STAGING_NEON_ENDPOINT` to a value specific to staging. The full endpoint id is enough. The guard checks the URL authority host and any `host` or `hostname` query values. Each must equal that variable, or start with that variable plus a dot. The URL must have no leading or trailing space.

Optional Environment `staging` secrets, names only: `SEED_TALENT_SUBJECT`, `SEED_SPONSOR_SUBJECT`, `SEED_ADMIN_SUBJECT`, `PRIVY_TEST_TALENT_EMAIL`, `PRIVY_TEST_BUSINESS_EMAIL`, `PRIVY_TEST_ADMIN_EMAIL`. The seed steps pass them through, the same way `tick.yml` reads the email names. An empty or missing `SEED_*_SUBJECT` secret leaves that user unlinked. An empty or missing `PRIVY_TEST_*_EMAIL` secret keeps the `{key}@example.com` fallback. The env-matrix marks those three `SEED_*_SUBJECT` names optional in staging and forbidden in development, preview, and production. Do not set any other `*_SUBJECT` name.

Checkout, then the guard, then `jdx/mise-action` and `pnpm install`, then seed and counts. The guard runs on the runner's preinstalled Node with Node built-ins only. Install uses `postgresql://placeholder@localhost:5432/placeholder` for `DATABASE_URL` and `DATABASE_URL_UNPOOLED`. Only the guard, seed, and count steps receive the staging secrets. The seed steps also receive `STAGING_NEON_ENDPOINT` and unset `PRODUCTION_DATABASE_URL`, so `assertSeedAllowed` uses the same staging marker as the guard script.

The workflow runs `pnpm db:seed` twice with `SEED_ALLOW=staging`. It counts public tables after each run. It fails when a table name or a row count differs.

## Scan after seed

Once staging exists, confirm the URL host matches `STAGING_NEON_ENDPOINT`, then scan. The scan prints table names and counts. It does not print emails or slugs.

```bash
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/assert-staging-database-url.mjs
DATABASE_URL="$STAGING_DATABASE_URL_UNPOOLED" node scripts/staging-checks.mjs scan
```

You should see `pass synthetic-scan`. An unset `DATABASE_URL` prints `skip` and exits 0.

The other staging checks (`smoke`, `headers`, `rate-limit`, `env-matrix`) are `node scripts/staging-checks.mjs <command>`. Live HTTP commands need `STAGING_BASE_URL`. If Preview protection is on, set `VERCEL_AUTOMATION_BYPASS_SECRET` in the environment that runs those commands. Set `PRODUCTION_HOST` in that same environment. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach. Do not put the secret or host names in the repository. See [Deployment](architecture/deployment.md) and the runbooks under `docs/runbooks/`.

`env-matrix` for staging and preview does not require `RESEND_API_KEY`. That name is forbidden in those slots. Staging must not send real mail. The app captures outbound mail outside production and logs only the template name. Set `MAIL_CAPTURE` and `MAIL_CAPTURE_SECRET` on the Preview slot for the develop branch when Playwright must read captured bodies. [ADR-0046](adr/0046-staging-mail-capture.md).

## Devnet payment fixtures (I242-17 J13, I109-7)

All three fixture transfers were made on devnet on 12 Dec 2026 and are finalized. No secret keys.

Payment recording (add-payment) only reads a transaction. It calls `getTransaction` (jsonParsed, `confirmed`) on the RPC at `https://${NEXT_PUBLIC_RPC_URL}` (host only, no scheme) and checks, in order: no on-chain error; the winner's wallet (`User.walletAddress`) appears as a token-balance `owner`; the balance's `mint` equals the listing token's `mintAddress`; the received amount (post minus pre, in UI units) is within 0.5% of the amount sent in the request. Sender and decimals are not checked.

### Fixtures

| Item | Value |
| --- | --- |
| Cluster | devnet (`api.devnet.solana.com`) |
| Token | test mint standing in for the seeded `USDC` row, 6 decimals |
| Mint | `DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4` (authority: payer) |
| Payer / mint authority | `H9sTMXQUrVBH42YtAb7nn5iwGMdcbdUunhWFFQxP4mAJ` |
| Winner wallet (`qa-talent-1`) | `3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt` |
| Tranche 1 | 500 USDC (500000000 raw) |
| Tranche 2 | 300 USDC (300000000 raw) |
| tx tranche 1 | `sNdxLrGeMa35i3gmf137cE836EjSStg8aDw8rk2vzaGNetaWPfK1ipCQ7bar7gq5zjmngiV7oXdB8HdCHnJAc1B` |
| tx tranche 2 | `5bXH344zkCfrRRwQWdjhpdAHTEY3MsdFcE7CG329q69CafDGyx1kse2zgp1hJJpj6Ant9M9b46KVVqeVcXApkJdy` |
| Explorer tranche 1 | https://explorer.solana.com/tx/sNdxLrGeMa35i3gmf137cE836EjSStg8aDw8rk2vzaGNetaWPfK1ipCQ7bar7gq5zjmngiV7oXdB8HdCHnJAc1B?cluster=devnet |
| Explorer tranche 2 | https://explorer.solana.com/tx/5bXH344zkCfrRRwQWdjhpdAHTEY3MsdFcE7CG329q69CafDGyx1kse2zgp1hJJpj6Ant9M9b46KVVqeVcXApkJdy?cluster=devnet |
| Bounty payment (TX3) | 500 USDC (500000000 raw) |
| tx bounty payment (TX3) | `35qbUpRnUR4Bn9RURsQZRKT7F44ZBiFbamB1EfQmb1UFApCifQgRdZiSkRTFbru9pzQcZSmt4LFUnnWqhrWocqRW` |
| Explorer bounty payment (TX3) | https://explorer.solana.com/tx/35qbUpRnUR4Bn9RURsQZRKT7F44ZBiFbamB1EfQmb1UFApCifQgRdZiSkRTFbru9pzQcZSmt4LFUnnWqhrWocqRW?cluster=devnet |

Tranches 1 (500) and 2 (300) pay the `qa-paid-project` (reward 800) winner `00000000-0000-4000-a000-000000000074`. A txId can be recorded only once (#357), so the `qa-winners-bounty` winner `00000000-0000-4000-a000-000000000070` (reward 500, `qa-talent-1`) has its own 500 transfer, TX3. The seed records no txId and still resets both submissions to unpaid.

### Where the keys live

Kept off-repo by the tech lead. Never in the repo, CI, a PR or chat.

### Redo after a devnet reset

Devnet is wiped now and then. If a txId stops resolving, redo the transfers. The mint, wallet and payer keypairs can be reused (their addresses stay the same), so the seed only changes if the txIds are pinned anywhere.

1. Fund the payer with devnet SOL. The RPC airdrop (`solana airdrop`) returns HTTP 410 on public devnet. Use https://faucet.solana.com (GitHub sign-in) or another web faucet, sending to the payer address above.
2. From the scratch project used to mint and transfer (kept off-repo by the tech lead, `npm i @solana/web3.js@1 @solana/spl-token@0.4`) run `node 02-fixtures.mjs`. It is idempotent: it creates the mint (6 decimals, payer as authority), both associated token accounts, mints 1000 to the payer, makes the two transfers with `transferChecked` (500 then 300), waits for `finalized`, re-fetches each with `getParsedTransaction` and writes `results.json`.
3. If the keypair files are gone too, generate new ones and update `DEVNET_USDC_MINT` and `QA_TALENT_1_WALLET` in prisma/seed.ts.
4. Update the two txIds above and in whatever the acceptance fixture reads, then re-run Seed staging (the CTO runs the "Seed staging" workflow).

Equivalent CLI (Solana CLI + spl-token), same keypairs:

```bash
solana config set --url https://api.devnet.solana.com --keypair <payer.json>
spl-token create-token --decimals 6 <mint.json>          # mint DWHU...
spl-token create-account DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4 --owner 3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt --fee-payer <payer.json>
spl-token create-account DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4
spl-token mint DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4 1000
spl-token transfer DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4 500 3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt --fund-recipient   # tranche 1
spl-token transfer DWHUDSnSc2UfVvDTHjA8navcFSaXFyiJNuwibrvB1GT4 300 3EeR2qZjsvSAsrEDoqn8JDaXMyt6jESmkj514YAuu4rt                    # tranche 2
```

### Verify a transaction resolves

```bash
curl -s https://api.devnet.solana.com -H 'content-type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getTransaction","params":["<TXID>",{"commitment":"confirmed","maxSupportedTransactionVersion":0,"encoding":"jsonParsed"}]}'
```

Expect `meta.err` null, and a `postTokenBalances` entry with owner = the winner wallet, mint = the mint above, and `uiAmountString` equal to the tranche total so far.

### Funding

Devnet RPC airdrops are closed (HTTP 410). faucet.solana.com needs a GitHub sign-in, and the proof-of-work faucet (`devnet-pow`) needs a small starting balance for fees and rent. Top up the payer from a faucet only when the balance runs low.

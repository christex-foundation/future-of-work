# Deployment

[ADR-0024](../adr/0024-cloud-first-hosting-portable-docker.md) is the hosting decision. It supersedes [ADR-0004](../adr/0004-hosting-on-prem-primary-cloud-standby-cdn.md). Baseline response headers stay [ADR-0023](../adr/0023-baseline-security-headers.md).

## Current

The app runs on Vercel in `fra1`. The database is Postgres 17 on a managed Postgres service (Neon), EU region ([ADR-0031](../adr/0031-neon-postgres-with-prisma-adapter-pg.md)). The app uses pooled `DATABASE_URL`. Migrate uses `DATABASE_URL_UNPOOLED`. The pool sets TLS itself ([ADR-0025](../adr/0025-postgres-tls-verify.md)).

GitHub Actions (`.github/workflows/ci.yml`) runs on pull requests and on pushes to `main`, `develop`, and `release/**`. Superseded runs cancel. The aggregate job `ci` is the only job named `ci`. It uses `if: always()`, needs `changes`, `hygiene`, `check`, `audit`, `image`, `gitleaks`, `semgrep`, `ruleset`, `policy`, `csp`, and `bundle`, and it fails if a needed gate failed, was cancelled, or is skipped when it should have run. Branch protection should require only `ci`.

Auto-merge is already on (`allow_auto_merge`). The CTO adds the required check named exactly `gates / evaluate` on `protect-main-develop` and on `release/*`. Do not add it to the `ci` aggregate. This change does not edit the ruleset.

`.github/workflows/gates.yml` is the `gates` workflow, job id `evaluate`, job name `gates / evaluate` (workflow name plus job, as GitHub displays it). That string is the check name the ruleset must require. Any failing run with that name blocks merge. It uses `pull_request_target` so GitHub runs the base branch's copy of the workflow. A PR edit to the workflow has no effect until it merges. `on.pull_request_target.branches` is only `develop`, `main`, and `release/**`: a PR into an attacker-created branch would run that branch's copy. It runs on those bases including docs-only changes. Adding a required label or editing the body re-runs it. Path to label mapping and the labeler allowlist are `.github/gates.yml`. Permissions are `pull-requests: read` and `contents: read`. There is no job with `pull-requests: write` and no secrets. Checkout is `ref: base.sha` with `persist-credentials: false` and `fetch-depth: 0`. The job fetches `pull/<n>/head` only to compute `git diff --name-only --no-renames "$BASE_SHA...$HEAD_SHA"` (three-dot, merge-base), so a change that is only on `develop` does not gate the PR. `--no-renames` keeps a rename-out of a gated path in the list. It never checks out or executes PR head code, never installs npm/pnpm from the PR, and never interpolates title, head ref, or body into `run:`. It `git show`s `scripts/ci/pr-gates.mjs` and `.github/gates.yml` from `BASE_SHA` into `$RUNNER_TEMP` and evaluates those copies. If either file is missing on the base, it fails closed with `gates not yet on base`. On the introducing PR, `develop` has no `gates.yml` yet, so the job does not run; that bootstrap is expected. The introducing PR merges on the SE's CLEAR and the CTO's `cto-approved` while `gates` is not yet a required check.

Path-to-label rules live in `.github/gates.yml`. The evaluator is `scripts/ci/pr-gates.mjs`. Policy lives in the Christex engineering handbook. Do not copy those rules here.

GitHub runs `.github/workflows/gates.yml` from `main`. The job still checks out `BASE_SHA` and `git show`s `scripts/ci/pr-gates.mjs` and `.github/gates.yml` from that base. A config or evaluator change applies to `develop` pull requests once it is on `develop`, and to `main` pull requests once it is on `main`. Only a change to `.github/workflows/gates.yml` itself needs a `hotfix/*` copy onto `main` before it runs.

The check log names the label and the SHA it was given at. The job does not post a pull-request comment (that would need `pull-requests: write`); the failure text is the comment.

A PR can add its own `pull_request` workflow with a job named `gates / evaluate` that always passes, producing a green check on the head SHA from the same GitHub Actions app. That does not close name collision by itself.

Required checks match by check name. GitHub documents that job names must be unique across workflows or results are **ambiguous** ([About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)). If a **check run** and a **commit status** share a name, **both** must pass ([Troubleshooting required status checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)). GitHub does **not** document two check runs with the same name from the same app: a passing duplicate **can mask** a failing real run (latest report / latest check suite per workflow; the required context has no wait-for-all). The smallest mitigation is: the real job also posts a commit status with a unique context via the API, and the ruleset requires that context. That needs `statuses: write` on the real job, and that would be the only write permission. It is **not** added here; the CTO set read-only permissions.

Residual risk: anyone who can add a label as an allowlisted login counts; stale labels stay on the PR but the required check fails; `committed` events timestamp from `author.date`, not push time, so order that disagrees with the timeline array is treated as ambiguous. The workflow self-edit residual is closed: `pull_request_target` runs the base copy, so a PR rewrite of `.github/workflows/gates.yml` has no effect until it merges with `cto-approved`. Duplicate check-run names remain a residual until the unique commit-status context is decided. `.github/CODEOWNERS` mirrors `.github/gates.yml`.

Agents enable squash auto-merge with `gh pr merge --auto --squash` right after they open a non-draft pull request into `develop`. There is no merging bot. Drafts, pull requests into `main`, and fork pull requests are not auto-merged.

`changes` sets `docs_only` when every changed path ends with `.md`. An empty file list is not docs-only. On a docs-only change, `check`, `audit`, `image`, `gitleaks`, `semgrep`, `csp`, and `bundle` skip, and `ci` still succeeds. `policy` and `ruleset` still run. A non-markdown path keeps every gate.

`hygiene` runs on pull requests. It checks a Conventional Commit title, that a pull request into `main` comes from `release/<name>` or `hotfix/<name>` ([ADR-0047](../adr/0047-main-merges-from-release-or-hotfix.md)), and that a new direct dependency has the `deps-approved` label.

`check` and `audit` install Node 24 and pnpm 10.34.9 through `jdx/mise-action` from `mise.toml`, then `pnpm install --frozen-lockfile`. `check` runs the licence allowlist (`scripts/ci/check-licenses.mjs`) on the installed tree, then `pnpm lint` (`biome check`), `pnpm exec biome format .` without `--write`, typecheck, and `node scripts/ci/check-ts-ratchet.mjs` ([ADR-0044](../adr/0044-typescript-strict-ratchet.md)). `pnpm knip` fails unused files and unused direct dependencies. The allowlist is `knip.jsonc`. `scripts/ci/check-forbidden-patterns.mjs` fails leftover Sumsub, Airtable, next-auth, next-axiom, MySQL, MariaDB, PlanetScale, or googleapis hosts, and `db push` under `.github`, `scripts`, and `package.json`. Then `prisma migrate deploy` on empty `postgres:17`, the drift check (`migrate diff --from-migrations --to-schema --exit-code`), `pnpm test` under a 90 second wall-clock budget (`scripts/ci/run-with-budget.mjs`), then `pnpm test:db`. After those tests, `scripts/ci/report-ci-time.mjs` reports the median of the last 10 completed `ci` workflow runs on `develop` against a 10 minute budget. On `pull_request` it is report-only (`--report-only`): it writes the median and budget to the job summary and emits a warning when over budget, and does not fail the job. On push it still fails when the median is over 10 minutes. The step uses `if: always()`. `check` grants `actions: read` for that query. Unit tests set Vitest `retry` to 0 and reject unexpected outbound `fetch`. Loopback fetch is allowed. `prisma db push` is not used. `pnpm audit --audit-level=high` fails `audit`. osv-scanner reports and does not fail `audit`. `gitleaks` and `semgrep` run in this workflow. `policy` checks the ADR index, SPDX headers on files added after `56c9f08a1`, and the seven handbook headings in `README.md`. `csp` runs `pnpm build`, starts the app, and `scripts/ci/check-csp-headers.mjs` against a live response ([ADR-0039](../adr/0039-csp-method.md) superseded). It asserts the enforced `Content-Security-Policy` is exactly `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, and `form-action 'self'` with no `script-src`, and that `Content-Security-Policy-Report-Only` carries the full policy including `script-src`. `bundle` runs one `next build`, `serwist build`, then starts the production server and `scripts/check-bundle-budget.mjs` in enforce mode ([ADR-0049](../adr/0049-one-first-view-byte-counter.md)). The script measures first-view transferred bytes with the shared Playwright module (same counter as acceptance P4). `budgets.json` `totalBytes` is 225,280. Four named ratchet totals on `/`, `/earn/signin`, `/earn/all`, and `/earn/listing/[slug]` can only shrink; they are not a waiver of acceptance P4. Each ratchet is max of five runs plus (max-min), with no extra 1,024 B jitter; that slack stays only on the global 225,280 cap. There is no separate 200 KiB eager-JS or 500 KiB total-JS cap in this job. The budget script also fails when `public/sw.js` is missing or the precache gzip is over `precacheGzipBytes` (300 KiB). Public first-view JS must not contain Privy, Solana kit, wallet adapters, gsap, `motion/react`, tiptap, or `posthog-js`. PostHog is a deferred chunk after `load`. gsap is not in the tree. TipTap and the AI SDK client load when the user opens an editor or the generate dialog. Third-party Actions are pinned to a full commit SHA. Checkout sets `persist-credentials: false`.

`.github/workflows/seed-staging.yml` is manual. You run it on `develop`, in the GitHub Environment `staging`, with `confirm` set to `seed-staging`. It uses the secret `STAGING_DATABASE_URL_UNPOOLED` and the variable `STAGING_NEON_ENDPOINT`. Optional Environment `staging` secrets `SEED_TALENT_SUBJECT`, `SEED_SPONSOR_SUBJECT`, `SEED_ADMIN_SUBJECT`, `PRIVY_TEST_TALENT_EMAIL`, `PRIVY_TEST_BUSINESS_EMAIL`, and `PRIVY_TEST_ADMIN_EMAIL` are passed into the seed steps (email names match `tick.yml`). Empty `SEED_*_SUBJECT` values leave those users unlinked. Empty `PRIVY_TEST_*_EMAIL` values keep the `{key}@example.com` fallback. The env-matrix marks those three names optional in staging and forbidden in development, preview, and production. Checkout, then the guard (runner Node, no third-party install), then `jdx/mise-action` and `pnpm install` with a non-secret placeholder URL, then seed and counts. Only the guard, seed, and count steps receive the staging secrets. It runs the seed twice and fails when public table counts differ. See [Load synthetic QA data](../dev-staging-data.md).

`.github/workflows/tick.yml` is the only job that runs `tests/acceptance` against staging, and the only thing that ticks, unticks, closes, or reopens issues. It runs on `push` to `develop`. The default branch is `main`. GitHub only starts `workflow_run` and `workflow_dispatch` from the workflow file on the default branch ([workflow_run](https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#workflow_run), [workflow_dispatch](https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#workflow_dispatch)). A `push` trigger uses the workflow file on the pushed branch, including files that are not on the default branch ([push](https://docs.github.com/en/actions/using-workflows/events-that-trigger-workflows#push)). Tick stays on `develop`, so the trigger is `on.push.branches: [develop]`. Concurrency is `tick-develop` with `cancel-in-progress: false`, so runs queue rather than race. The job waits for a successful GitHub `develop` staging deployment for that sha (Deployments API, no host names), then ticks. `--wait-staging` exits 0 with a notice and does not tick when our Vercel project reports that deployment as canceled or error, or when `origin/develop` has moved past `TICK_SHA`. Foreign Vercel scopes are ignored ([#336](https://github.com/christex-foundation/future-of-work/pull/336)). The Tick job timeout is 20 minutes; the Acceptance step is 12 minutes. Playwright uses an auth `setup` project (one worker; raise to 3 only after 5 stable Tick runs), `actionTimeout` 10s, `navigationTimeout` 30s, and `globalTimeout` 9 minutes. The pnpm store and Playwright browsers are cached. `deployment_status` is not used. Before any checkout or artifact, the job asks `GET /repos/{owner}/{repo}/compare/develop...{TICK_SHA}` and continues only when `status` is `identical` or `behind`. Checkout is `ref: refs/heads/develop` with `persist-credentials: false`, so `scripts/tick.ts` comes from the develop tree, not from `TICK_SHA`. The gate fails closed if `DEVELOP_HEAD` is empty or if the sha is not an ancestor of `origin/develop`. It runs the Playwright suite under `tests/acceptance` against `vars.STAGING_URL` (never a hardcoded host), with the signed-in Privy, mail-capture, and bypass secrets that used to live on `acceptance-signed-in`. After Playwright it uploads `test-results/report.json` and `test-results/junit.xml` as artifact `develop-acceptance-report` with 14-day retention (`if: always()`), and emits a warning annotation when the run failed. That name is stable: a later regression gate compares against it. A failed Playwright auth setup project skips issue updates with a warning, because skipped tests would be counted as failed. `.github/workflows/acceptance.yml` is pull-request report-only and does not run on develop. Tick waits for the `ci` workflow on that sha (`--event push --branch develop`) and downloads JUnit only from a run whose `status` is `completed` and whose `conclusion` is `success` (`ci-unit-report`, and `ci-db-report` when present). If every listed run has completed and none succeeded, the fetch exits immediately instead of waiting. Any other conclusion fails closed. `[AC:#<issue>/<ID>]` tags are parsed only by `scripts/parse-ac.ts`. Identity is the pair (issue number, ID): a result for `#115/S4` can only affect #115's S4 box. Bare `[AC:ID]` titles are unscoped and ignored. A scoped ID ticks only from passing `tests/acceptance` results. ci JUnit may only fail a scoped ref (untick). Untested boxes keep their current mark on that issue and never tick. Checkbox lines whose first token is not a board ID (`G5`, `I242-1`, `OFL-01a`) are left alone. An issue with no parsed boxes is not closed or reopened. Playwright JUnit or `report.json` that is missing, empty, truncated, or has zero tests fails the job before any issue edit. `--dry-run` prints planned changes and writes nothing. Lines with `(manual: …)` are left alone. A `(rollup: …)` line ticks only from its listed children. The job edits checkboxes on `fow-board` issues, closes an issue when every box is ticked, and reopens it with a comment naming failing IDs only when a previously ticked parsed box now fails. The board sync does not close or reopen. The QA Lead's issue-reopen routine is retired. The job is idempotent. Immediately before any issue write, it re-fetches `origin/develop`. It skips with no edits when `TICK_SHA` is not an ancestor of that head, or when a newer develop SHA is already recorded in a hidden `<!-- tick-sha:... -->` marker on a board issue. Comparison is by git ancestry, not by time. Write permission is `issues: write` only. Reads are `contents: read`, plus `actions: read` (to download the `ci` artifact) and `deployments: read` (to wait for staging). `check` uploads `test-results/unit-junit.xml` as `ci-unit-report`. Do not put the staging URL, deployment ids, or host names in the repository.

`scripts/staging-checks.mjs` is the staging drill script (FND-29). Commands: `env-matrix`, `smoke`, `headers`, `rate-limit`, `cache`, `scan`, `all`. Live HTTP commands need `STAGING_BASE_URL` and abort unless `GET /` returns `X-Robots-Tag: noindex`. When Preview protection is on, set `VERCEL_AUTOMATION_BYPASS_SECRET` in the environment that runs those commands. The script then sends `x-vercel-protection-bypass` on each GET, and only when the `STAGING_BASE_URL` host is a `.vercel.app` DNS label suffix or an exact name in `STAGING_ALLOWED_HOSTS`, and is not `PRODUCTION_HOST`. Set `PRODUCTION_HOST` in the drill environment. If production itself is on a `*.vercel.app` host and `PRODUCTION_HOST` is unset, the bypass header could still attach. Any other host fails before a request is sent. It does not send `x-vercel-set-bypass-cookie`. If the variable is unset, it sends no bypass header and does not fail for that reason. Do not put the secret or host names in the repository. `scan` needs `DATABASE_URL` and refuses a non-local host that fails `assert-staging-database-url`. If `STAGING_BASE_URL` or `DATABASE_URL` is unset, the command prints `skip` and exits 0, so CI does not fail when staging is missing. `env-matrix --check-example` is in `ci` and compares names in `.env.example` to the inventory. It never prints values. The starter secrets inventory is [Secrets inventory](../security/secrets-inventory.md). Runbooks: [restore](../runbooks/restore-staging.md), [portability](../runbooks/portability-staging.md), [rollback](../runbooks/rollback-staging.md). Restore and portability wait for the Neon staging branch (FND-32). Rollback re-points `$STAGING_URL` at a previous `develop` deployment. There is no custom Vercel environment.

Smoke also GETs the seeded listing `/earn/listing/qa-open-bounty` and a home image whose `Content-Type` is `image/*`. Sign-in is not part of this script; it belongs in tick's staging Playwright run. The `verify` job in `.github/workflows/tick.yml` (`needs: tick`) runs `smoke` on push to `develop` (same trigger as the rest of that workflow). `STAGING_BASE_URL` is `vars.STAGING_URL`. The job binds no secrets and has job-level `contents: read`. Do not put hosts or secrets in the workflow file.

`.github/workflows/staging-perf.yml` measures the develop staging deployment (FND-30). It is not smoke and it does not tick AC boxes. It runs after the Tick workflow completes successfully on `develop` (`workflow_run`), and on `workflow_dispatch`. Tick is the one mechanism that confirms the deploy. GitHub Actions then runs `lighthouse` (Slow 4G then J26) and `playwright` (first-view bytes, origins, warm navigation, TTFB) against `github.event.workflow_run.head_sha` (or `github.sha` on dispatch). The aggregate job `staging-perf` fails if a needed child failed or skipped when it should have run. GitHub only starts `workflow_run` from the default branch (`main`), so until this workflow file is on `main`, run it with `workflow_dispatch`. Set repository variable `STAGING_URL`. When Preview protection is on, set repository secret `VERCEL_AUTOMATION_BYPASS_SECRET`. Do not put those values in the repository. A red `staging-perf` job blocks the release-candidate tag. See [Tag a release candidate](../runbooks/release-candidate.md).

```mermaid
flowchart LR
  tick["Tick success on develop"]
  lh["lighthouse"]
  pw["playwright"]
  gate["aggregate staging-perf"]
  tick --> lh --> gate
  tick --> pw --> gate
```

`image` builds the Docker targets `app` and `migrate` on pull requests and on pushes to `develop`. It does not push to a registry. A push to `main` skips `image`, and `ci` treats that skip as allowed.

### Git release flow

`develop` is the next release and deploys to staging. Work branches squash-merge into it. Production is `main`. The tech lead tags `vX.Y.Z-rc.N` on `develop`, cuts `release/x.y` at that tag, and opens the release PR from `release/x.y` into `main`. Production deploys from the `vX.Y.Z` tag. A `hotfix/<name>` branch starts from the production tag, merges into `main`, and is merged back into `develop`.

```mermaid
flowchart LR
  work["feat/ fix/ chore/ docs/"] --> develop
  develop -->|"cut at vX.Y.Z-rc.N"| release["release/x.y"]
  release -->|"release PR"| main
  hotfix["hotfix/*"] -->|"hotfix PR"| main
```

`vercel.json` sets `installCommand` to `pnpm install --frozen-lockfile`. `next.config.ts` sets `output: 'standalone'`. Vercel ignores `output`. Rewrites for `/docs-keep/*` and `/cdn/*` stay in the Next server. There is no custom server. `src/lib/security-headers.ts` owns the baseline response headers. `headers()` sends them on `/:path*` and does not send CSP. `src/proxy.ts` sets `Content-Security-Policy` to `frame-ancestors 'self'`, `base-uri 'self'`, `object-src 'none'`, and `form-action 'self'`, and sets `Content-Security-Policy-Report-Only` to the full policy including `script-src` with no hashes. See [ADR-0023](../adr/0023-baseline-security-headers.md) and [ADR-0039](../adr/0039-csp-method.md).

`APP_ENV` and `NEXT_PUBLIC_SITE_URL` are required and are read at build time. Each environment gets its own `next build`. See [ADR-0021](../adr/0021-app-env-helper.md).

Share-card routes load Inter latin **WOFF** (not WOFF2) from `src/assets/og-fonts/` through `new URL(..., import.meta.url)` so the serverless trace includes the files and Satori can parse them. They do not read `public/fonts` from `process.cwd()`. `GET /api/dynamic-og/listing` looks up a published listing by `id`. A missing, unpublished, or malformed id returns the same 404 (`Cache-Control: no-store`) and does not render draft title, reward, or sponsor. A published listing card is user-agnostic and may send `public, max-age=60, s-maxage=60, stale-while-revalidate=600`. Extra query parameters do not change those bytes. Generation errors return a generic PNG, never 500. Query strings are already decoded by `URLSearchParams`. Listing share cards do not fetch relative, SVG, or loopback images (`next/og` throws SSRF protection on localhost). Token ticker text still renders. Same-origin type SVGs stay unused.

`RESEND_API_KEY` is required in production and forbidden in development, staging, and preview. `sendEmail` sends live mail only when `APP_ENV` is `production`. Other values, including unset, log the template name and do not call the provider. When `MAIL_CAPTURE` is exactly `true` and `MAIL_CAPTURE_SECRET` is set, that capture path also writes the rendered body to `resend_logs` (`status = captured`). `GET /api/email/captured` returns those rows for one recipient. It requires header `x-mail-capture-secret`. Both variables are forbidden in production. The process throws at startup if production has either set, or if `MAIL_CAPTURE=true` without the secret. See [ADR-0046](../adr/0046-staging-mail-capture.md). `NEXT_PUBLIC_RPC_URL` is required in every slot. The Privy tree the auth facade mounts, and the payout wallet helpers, still read it.

`AGENT_EMAIL_DOMAIN` is the host for agent registration emails (`agent+{userId}@{domain}`). `resolveAgentEmailDomain()` rejects a value that contains `@` or a URI scheme. It is required in `staging`, `preview`, and `production`. `development` and `test` use `agents.example.invalid` when it is unset. There is no Superteam hostname fallback. `next.config.ts` calls it at process load, the same way it reads `APP_ENV`. `src/lib/env.ts` calls it again when that module loads in Node.

Redis is optional in development, test, and preview. With neither Upstash variable set, cache and rate limits stay in memory for that one process. Staging and production require both Upstash variables ([ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md)).

### Rate limit client address

`clientIp` in `src/lib/client-ip.ts` is the rate-limit key. The decision is [ADR-0022](../adr/0022-redis-optional-in-memory-fallback.md).

On Vercel, set nothing else. `VERCEL=1` uses the first `x-vercel-forwarded-for` hop. It ignores `x-real-ip` and `x-forwarded-for`. A missing or unusable header uses the `unknown` bucket.

Off Vercel, set `TRUSTED_PROXY_IPS` to the addresses of the reverse proxy, separated by commas. Use the address the app socket reports for that proxy. Leave `TRUSTED_PROXY_HEADER` unset so the app reads `x-real-ip`. Set it to `x-forwarded-for` only when the proxy writes that header instead.

The proxy replaces the chosen header with the client address. It does not copy or append a value the client sent.

```nginx
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $remote_addr;
```

A Pages route trusts the header only when the socket address is in `TRUSTED_PROXY_IPS`. A request from any other address keeps the socket address.

App Router routes, including `GET /api/og/get`, have no socket address. When `TRUSTED_PROXY_IPS` is set, those routes use the proxy header. Run the app so only the proxy can connect to it. On a Docker network, publish the proxy port and do not publish the app port.

Leave `TRUSTED_PROXY_IPS` unset and the process logs one warning at startup. Forwarded headers are ignored. Pages routes then share the proxy socket address. App Router routes, including `POST /api/report-listing`, share the `ip:unknown` bucket. Off Vercel, set `TRUSTED_PROXY_IPS` or every client shares that bucket.

## Image

`Dockerfile` has two targets. Both use `node:24-bookworm-slim` and pnpm from corepack.

| Target          | Command                 | When it exits               |
| --------------- | ----------------------- | --------------------------- |
| `app` (default) | `node server.js`        | When the process is stopped |
| `migrate`       | `prisma migrate deploy` | After the command finishes  |

The `app` stage copies `.next/standalone`, then `public` (so generated `sw.js` wins), then `.next/static`. It runs as `node`. `PORT` defaults to 3000 and `HOSTNAME` is `0.0.0.0`. `NODE_OPTIONS` is `--max-old-space-size=1536`. A `HEALTHCHECK` calls `GET /healthz`.

Pass runtime config with `-e` or an env file. Do not bake secrets into the image. `NEXT_PUBLIC_*` is already inlined, so build one image per environment. The CI image build passes placeholders for Privy, Resend, the webhook secret, and the Solana RPC URLs (`example.invalid`, `wss://example.invalid`). `next build` constructs those clients while it collects routes.

On a host, publish `127.0.0.1:3000` and put a reverse proxy in front. On a Docker network, publish the proxy port and do not publish the app port. Set `TRUSTED_PROXY_IPS` to the proxy address the app socket reports. Run the app container read-only, with tmpfs on `/tmp` and `/app/.next/cache`.

`GET /healthz` needs no auth. It returns 200 `{"status":"ok","version":"<git sha>"}` when `SELECT 1` finishes within 1 second. It returns 503 when the check fails. `Cache-Control` is `no-store`. Set `GIT_SHA` to the commit at build or at run.

API responses default to `Cache-Control: private, no-store` ([ADR-0045](../adr/0045-api-cache-private-no-store.md)). `vercel.json` sets that on `/api/:path*`. `src/proxy.ts` sets the same header from `applyApiCacheControl`. Only prefixes on `PUBLIC_API_CACHE_PREFIXES` in `src/lib/cache-control.ts` may send `public` or `s-maxage`. Public HTML, hashed static files, and `/healthz` keep the classes in [ADR-0024](../adr/0024-cloud-first-hosting-portable-docker.md).

## Logs

[ADR-0026](../adr/0026-json-logs-and-request-ids.md). Each server log is one JSON object on stdout for `debug` and `info`, and on stderr for `warn` and `error`.

The fields are `ts`, `level`, `msg`, `requestId`, and `env`. `env` is `APP_ENV`, or `unset` when that variable is empty. `sha` is present only when `GIT_SHA` is set.

`src/proxy.ts` reads `x-request-id`. It keeps the value when the value is 8 to 128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_`, and `-`. Otherwise it generates a UUID. It sets that value on the request forwarded to the route and on the response. In the same pass it sets the short enforced `Content-Security-Policy` and the full `Content-Security-Policy-Report-Only` ([ADR-0039](../adr/0039-csp-method.md)).

App Router logs read that request header from the Next.js request store. Pages routes that use `withAuth`, `withSponsorAuth`, or `withAgentAuth` bind the same header for the handler. `POST /api/email/manual/support` binds it too, because that route rate-limits before auth. Other Pages routes still return the header. Their log lines have `requestId` null until they bind it.

The writer masks emails, phone numbers, `0x` wallet addresses, bearer tokens, JWTs, and IP addresses in the message. It also replaces values of those field names with `[redacted]`. Rate-limit logs name the route and the result. They do not include the limiter identifier.

```mermaid
flowchart LR
  users(["Users"])
  subgraph vercel ["Vercel, fra1"]
    web["Next.js"]
  end
  subgraph dc ["Self-hosted data centre"]
    proxy["Reverse proxy"]
    app["app container"]
    migrate["migrate container"]
  end
  db[("Postgres 17")]
  redis["Redis 7 and HTTP proxy, optional"]
  users --> web
  users --> proxy --> app
  web --> db
  app --> db
  migrate --> db
  app -.-> redis
```

## Migrations

`prisma/migrations/0_init` is the baseline generated from the current schema. It is not a data copy.

For a database that already has the tables, including production, the operator marks the baseline as applied and does not execute it:

```bash
prisma migrate resolve --applied 0_init
```

After that mark, run schema changes with the `migrate` image:

```bash
docker build --target migrate -t fow-migrate .
docker run --rm -e DATABASE_URL="$DATABASE_URL" fow-migrate
```

The app container never runs migrations. Rollback is the previous Vercel deployment, or the previous image digest at the data centre. Neither path runs a down migration.

## Recovery

Failover from the data centre to the cloud standby targets an RPO of 15 minutes and an RTO of 2 hours. ADR-0004's 24-hour RPO and 8-hour RTO are superseded.

## Errors

[ADR-0027](../adr/0027-sentry-eu-server.md). The server SDK is `@sentry/nextjs`. It starts only when `SENTRY_DSN` is a URL whose host is `ingest.de.sentry.io` or a subdomain of that host. Any other value, including unset, skips `Sentry.init`. The browser SDK is not loaded, so the Content Security Policy does not name Sentry. Uncaught browser errors go to `POST /api/client-error` (`connect-src 'self'`) through a two-hop `installClientErrorBeacon`.

`@sentry/nextjs` 11 replaced `sendDefaultPii` with `dataCollection`. This init turns off user info, cookies, HTTP headers, HTTP bodies, query parameters, and stack-frame variables. `beforeSend` rebuilds the event from an allowlist: no `request.env`, no cookies, no query string, no `request.data`, `user.id` only, recursive masking of `contexts` and `tags`, and extra leaves redacted except numbers, booleans, and `EXTRA_VALUE_ALLOWLIST`. `POST /api/client-error` checks origin, then rate-limits, then rejects a missing or oversized `Content-Length`, then reads at most 4096 bytes. `environment` is `APP_ENV`. `release` is `GIT_SHA` when that variable is set. `tracesSampleRate` is `0.01`.

Source maps are not uploaded. The build does not use `withSentryConfig`, and CI has no Sentry auth token. Uploading maps is a later change.

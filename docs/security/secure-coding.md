# Secure coding

This repository follows the Christex Secure Coding Standard, handbook v1.4.

## Helpers

The standard names four helpers. The paths are `lib/server/log/`, `lib/server/safe-fetch/`, `lib/server/vendors/`, and `lib/server/data/`. Application source in this repository lives in `src/`. Each helper path here starts with `src/lib/server/`. The word `server` in that path is the standard's name.

| Helper | Path | State |
| --- | --- | --- |
| log | `src/lib/server/log/` | done |
| safe-fetch | `src/lib/server/safe-fetch/` | done |
| vendors | `src/lib/server/vendors/` | planned |
| data | `src/lib/server/data/` | planned |

Callers import the logger, `maskLogString`, and `maskLogValue` from `@/lib/server/log`. The log module imports no Node.js built-in. It does not import `server-only`. These client hooks import the logger:

- `src/features/sponsor/hooks/useSlugValidation.ts`
- `src/features/sponsor/hooks/useSponsorNameValidation.ts`
- `src/features/talent/utils/useUsernameValidation.ts`

Adding `server-only` to the log module would break those hooks.

## API errors

Unknown and Prisma failures leave the route through `internalErrorBody` in `src/lib/server/api-error.ts`. The JSON body is `{ error, requestId }` with status 500. `error` is always the string `Internal server error`. The real error is logged with the request id. App Router sponsor-dashboard routes, including `GET /api/sponsor-dashboard/templates`, use `validateSession` from `src/features/auth/utils/getSponsorSession.ts`.

`src/lib/server/api-error-leak.test.ts` fails if `src/app/api` or `src/pages/api` serialises `error.message` in a `json()` or `JSON.stringify()` call.

## deps-approved

A pull request that adds a direct dependency has the `deps-approved` label. The label means the Tech Lead reviewed an allowlisted package. The `hygiene` job in `.github/workflows/ci.yml` fails the aggregate check `ci` when a new key appears in `dependencies` or `devDependencies` and the label is missing. A version bump of a package that is already direct does not need the label. `.github/gates.yml` also requires `deps-approved` when `package.json` or `pnpm-lock.yaml` changes, and only an allowlisted GitHub account's most recent `labeled` event counts. Workflows, licence files, and waivers need `cto-approved`. Off-allowlist licences fail the existing licence check, not `gates`. The SE's `Security review: CLEAR at <sha>` comment is the audit trail while the allowlist is a shared account.

## Accepted risks

### Duplicate GitHub Actions check name `gates / evaluate`

**Risk:** A pull request can add its own `pull_request` workflow with a job named `gates / evaluate` that always passes, producing a green check on the head SHA from the same GitHub Actions app as the real `pull_request_target` job. GitHub matches required checks by name and calls duplicate job names across workflows **ambiguous** ([About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)). A passing duplicate can mask a failing real run.

**Why accepted:** Insider-only. The shared author account already has write access. Workflow PRs are `security-sensitive` and SE-reviewed. The real base gate fails visibly when `.github/workflows/**` changes without `cto-approved`, and there is a test for that (`[AC:I278-3] fails a PR that adds .github/workflows/fake.yml without cto-approved`).

**Rejected mitigation:** Post a commit status with a unique context from the real job (`statuses: write`) and require that context on the ruleset. A pull request's own workflow can post the same status, and the ruleset can only pin to the shared GitHub Actions app. The job stays `contents: read` and `pull-requests: read`.

Accepted by: CTO, 11 Dec 2026

SE duplicate-name test: not run live. The job is read-only, so this change cannot create a colliding check. GitHub documents two required checks with the same name as unspecified ([About protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches)). A first success may satisfy auto-merge before a later failure. Pinning `integration_id` cannot tell two GitHub Actions workflows apart. Open action: a human runs a live test on a throwaway branch.

**Revisit when:** the org moves to GitHub Team or Enterprise, or contributors outside the org land.

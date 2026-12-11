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

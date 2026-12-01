# Secure coding

This repository follows the Christex Secure Coding Standard, handbook v1.4.

## Helpers

The standard names four helpers. The paths are `lib/server/log/`, `lib/server/safe-fetch/`, `lib/server/vendors/`, and `lib/server/data/`. Application source in this repository lives in `src/`. Each helper path here starts with `src/lib/server/`. The word `server` in that path is the standard's name.

| Helper | Path | State |
| --- | --- | --- |
| log | `src/lib/server/log/` | done |
| safe-fetch | `src/lib/server/safe-fetch/` | planned |
| vendors | `src/lib/server/vendors/` | planned |
| data | `src/lib/server/data/` | planned |

Callers import the logger, `maskLogString`, and `maskLogValue` from `@/lib/server/log`. The log module imports no Node.js built-in. It does not import `server-only`. These client hooks import the logger:

- `src/features/sponsor/hooks/useSlugValidation.ts`
- `src/features/sponsor/hooks/useSponsorNameValidation.ts`
- `src/features/talent/utils/useUsernameValidation.ts`

Adding `server-only` to the log module would break those hooks.

## deps-approved

A pull request that adds a direct dependency has the `deps-approved` label. The label means the dependency was reviewed.

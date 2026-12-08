<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0044: TypeScript strict flags and a falling suppression ratchet

- Status: Accepted
- Date: 2026-12-08
- Deciders: Exit Bar A7 (FND-28)
- Relates to: [ADR-0019](0019-future-of-work-project-stack.md)

## Context and problem statement

`tsconfig.json` already has `strict` and several extra flags (`noImplicitAny`, `noUncheckedIndexedAccess`, `noUnusedLocals`). Biome `#87` makes `noExplicitAny` an error in `src/sldtp/**` and `tests/**`, and a warning elsewhere. Nothing stops a new `@ts-ignore`, a reasonless `@ts-expect-error`, or another `any` in the warning areas. `exactOptionalPropertyTypes`, `noImplicitOverride`, and `verbatimModuleSyntax` were still off.

## Decision drivers

- Turn on the flags whose current error count is zero
- Keep a falling count for `any` in Biome's warning areas and for TS suppressions
- Ban `@ts-ignore` and `@ts-nocheck`. A `@ts-expect-error` needs a same-line reason
- Do not add a dependency for the check
- Do not enable a flag whose fix does not fit this change

## Considered options

1. Enable the remaining flags and fix every error in this PR
2. Count-based falling ratchet with a committed JSON baseline (chosen)
3. Per-file allowlists of `any` and suppressions

Option 1 does not fit for `exactOptionalPropertyTypes` (323 errors on `develop` at `66ad70ad7`). Option 3 fights every move of a line. Option 2 is the same grain as the bundle budget: a number that can only fall.

## Decision outcome

Option 2.

`noImplicitOverride` and `verbatimModuleSyntax` are on. Measured `tsc` error count for both was 0. Vitest still evaluates `import { type T }` as a runtime import when `verbatimModuleSyntax` is on, which pulls modules that test mocks do not construct. Biome `useImportType` is an error with `style: separatedType`. `biome check --write --only=lint/style/useImportType` rewrites those imports to `import type { T }`, which is erased.

`exactOptionalPropertyTypes` stays off. Measured error count: **323**. The same ratchet tracks that count by running `tsc --noEmit --pretty false --exactOptionalPropertyTypes`. Enable the flag in a later PR when the count is 0.

`scripts/ci/check-ts-ratchet.mjs` walks TypeScript files (skipping `src/sldtp/`, `tests/`, and `src/generated/` for `any`, because those trees already fail Biome on `noExplicitAny`). It compares counts to `scripts/ci/ts-ratchet-baseline.json`. A rise fails CI. A fall prints `lower the baseline:` and still passes. The `check` job runs the script after `pnpm check-types`.

Baseline on this decision: `any` 306, `suppressions` 0, `exactOptionalPropertyTypes` 323.

### Consequences

- Good: warning-area `any` and new suppressions cannot grow without a baseline edit that a reviewer sees. A7 is a CI gate, not a hope.
- Bad: `exactOptionalPropertyTypes` is a second `tsc` pass on the `check` job until the flag is on. The `any` scanner is a type-context regex, not the TypeScript checker. It matched Biome's 306 `noExplicitAny` warnings on this head.

### Confirmation

`node scripts/ci/check-ts-ratchet.mjs` prints `OK any=306 suppressions=0 exactOptionalPropertyTypes=323` on this head. Unit tests cover a rise, a fall, `@ts-ignore`, a reasonless `@ts-expect-error`, and the committed baseline.

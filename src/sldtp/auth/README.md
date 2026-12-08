<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# auth

Purpose: map a Privy token to `User` and a role.

Public API: `index.ts` exports `AUTH_MODULE` and `AuthModuleId`. No behaviour yet.

The client load-on-intent facade lives in `src/features/auth/` until this module owns it.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/platform`. Not `src/pages`. Not another module's internals.

Spec: spec §3.4, [ADR-0006](../../../docs/adr/0006-identity-with-privy-roles-in-sldtp.md), [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: J1 sign-in.

Tests: `src/sldtp/auth/*.test.ts`. None yet.

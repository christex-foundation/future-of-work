<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# auth

Purpose: map a Privy token to `User` and a role. Admin and hub-manager actions also require the signed `sldtp-step-up` cookie from Privy emailed-code MFA (ADR-0006).

Public API: `index.ts` exports `AUTH_MODULE`, `AuthModuleId`, `requireRole`, `requirePrivilegedUser`, `loadPrivilegedPage`, `issueStepUpCookie`, `buildStepUpClearCookieHeader`, `stepUpCookieIsSecure`, `systemClock`, `initEmailStepUp`, `verifyEmailStepUp`, `consumeStepUpInitLimit`, `consumeStepUpVerifyLimit`, `getStepUpCookieSecret`, and the auth types.

The client load-on-intent facade lives in `src/features/auth/` until this module owns it.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `src/lib/server/safe-fetch`, `src/lib/privy`, `src/lib/ratelimit`. Not `src/pages`. Not another module's internals.

Spec: spec §3.4, spec §7, [ADR-0006](../../../docs/adr/0006-identity-with-privy-roles-in-sldtp.md), [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md), exit bar S5, issue #316.

Journeys: J1 sign-in. Admin emailed-code step-up.

Tests: `src/sldtp/auth/*.test.ts`. Cookie binding, freshness, missing cookie, stale cookie, and non-admin are covered on `requireRole`.

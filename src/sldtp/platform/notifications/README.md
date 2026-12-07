<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# notifications

Purpose: outbound notifications. Other modules import this through `@/sldtp/platform`, not this path.

Public API: re-exported from `src/sldtp/platform/index.ts` as `NOTIFICATIONS_MODULE` and `NotificationsModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/log`. Not `src/pages`. Not a domain module.

Spec: spec §21, [ADR-0009](../../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: later notification work.

Tests: `src/sldtp/platform/**/*.test.ts`. None yet.

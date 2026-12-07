<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# hubs

Purpose: hub roster, CSV import, and attendance.

Public API: `index.ts` exports `HUBS_MODULE` and `HubsModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/auth`, `@/sldtp/learning`, `@/sldtp/platform`. Not `src/pages`. Not another module's internals.

Spec: HUB rows, [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: hub staff and attendance.

Tests: `src/sldtp/hubs/*.test.ts`. None yet.

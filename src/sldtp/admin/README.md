<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# admin

Purpose: admin UI. Reporting lives in `admin/reporting`.

Public API: `index.ts` exports `ADMIN_MODULE`, `AdminModuleId`, `REPORTING_MODULE`, and `ReportingModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/learning`, `@/sldtp/platform`. Not `src/pages`. Not another module's internals.

Spec: admin and reporting rows, [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: J24 reports.

Tests: `src/sldtp/admin/*.test.ts`. None yet.

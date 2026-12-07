<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# reporting

Purpose: admin reporting. Other modules import this through `@/sldtp/admin`, not this path.

Public API: re-exported from `src/sldtp/admin/index.ts` as `REPORTING_MODULE` and `ReportingModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/platform`. Not `src/pages`.

Spec: reporting rows, [ADR-0009](../../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: J24.

Tests: `src/sldtp/admin/**/*.test.ts`. None yet.

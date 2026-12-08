<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# platform

Purpose: env, mail, audit, i18n, and media paths. Notifications live in `platform/notifications`. This module imports no domain module.

Public API: `index.ts` exports `PLATFORM_MODULE`, `PlatformModuleId`, `NOTIFICATIONS_MODULE`, and `NotificationsModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`. Not `src/pages`. Not `@/sldtp/auth`, `learning`, `skills`, `hubs`, or `admin`.

Spec: spec §21 for notifications, [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md), [ADR-0021](../../../docs/adr/0021-app-env-helper.md).

Journeys: shared platform paths.

Tests: `src/sldtp/platform/*.test.ts`. None yet.

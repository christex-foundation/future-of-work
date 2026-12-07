<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# skills

Purpose: skills taxonomy and user skills.

Public API: `index.ts` exports `SKILLS_MODULE` and `SkillsModuleId`. No behaviour yet.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/platform`. Not `src/pages`. Not another module's internals.

Spec: SKL rows, [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: matching and skill badges on later jobs work.

Tests: `src/sldtp/skills/*.test.ts`. None yet.

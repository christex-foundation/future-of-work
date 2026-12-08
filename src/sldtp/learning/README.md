<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# learning

Purpose: courses, quizzes, sync, and certificates.

Public API: `index.ts` exports `LEARNING_MODULE`, `LearningModuleId`, `cacheVerdict`, `mayCacheResponse`, `OFFLINE_PATH`, and the cache-policy types. Production pages load `/register-sw.js`, which registers `/sw.js`. The worker precaches `/offline.html`. Lesson caches and the outbox are later slices.

Allowed imports: `src/lib/server/data`, `src/lib/server/log`, `@/sldtp/skills`, `@/sldtp/platform`. Not `src/pages`. Not another module's internals.

Spec: spec learning chapters, [ADR-0003](../../../docs/adr/0003-nextjs-fork-is-the-whole-platform.md), [ADR-0011](../../../docs/adr/0011-offline-learning-service-worker.md), [ADR-0009](../../../docs/adr/0009-src-sldtp-module-boundary.md).

Journeys: J14 to J16.

Tests: `src/sldtp/learning/*.test.ts`. `cache-policy.test.ts` covers what the worker may cache.

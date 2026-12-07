<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# R1 learning design pack (J14, J15, J16)

This is a design-only pack. It contains no product code. The CTO reviewed it on 7 Dec 2026 and approved it with changes; the Delivery Lead ruled on the open questions the same day; the CTO accepted the Q2a recommendation the same day. Those changes are applied here. ADRs 0040–0043 stay Proposed until the remaining Delivery Lead items close.

In slice L0 the ADRs go in `docs/adr/` with index rows in `docs/README.md` (there is no `docs/adr/README.md`). The other files live in this directory. The Prisma fragment is [learning-schema.md](learning-schema.md) (a fenced copy, not a live `.prisma` file).

| File | What it is |
| --- | --- |
| [schema-proposal.md](schema-proposal.md) | Tables, relations to `User`, keys and indexes, which completion rule applies where, versioning and soft delete, personal data, audit triggers, grants, deferred items, prerequisites |
| [learning-schema.md](learning-schema.md) | Prisma fragment: 18 tables and 28 foreign keys, validated against `develop` with Prisma 7 |
| [../../adr/0040-course-content-format-and-storage.md](../../adr/0040-course-content-format-and-storage.md) | Content as imported packages stored as rows; sanitised HTML bundles; supersedes the content part of ADR-0015 |
| [../../adr/0041-learning-progress-and-offline-sync.md](../../adr/0041-learning-progress-and-offline-sync.md) | Outbox and idempotent sync on Serwist. Supersedes ADR-0011 in part (sync, scoring and completion at sync, graded-quiz bundles); purge for all users (ADR-0022) |
| [../../adr/0042-assessment-storage-and-scoring.md](../../adr/0042-assessment-storage-and-scoring.md) | Learner lock, compare-and-set attempts with shuffle, autosave and EXPIRED_SCORED, placement rules, stage unlock and completion, the STG-04 stub |
| [../../adr/0043-certificate-issue-and-verification.md](../../adr/0043-certificate-issue-and-verification.md) | Programme certificate as a printable A4 page with an SVG QR code, public verify page, revoke and reissue, erasure |
| [contracts.md](contracts.md) | Learner, hub and admin API sketches, plus the `learning/index.ts` contract and the agent surfaces |
| [slices.md](slices.md) | PR-sized slices in dependency order, with a traceability table |
| [open-questions.md](open-questions.md) | Rulings on Q1–Q20 and Q2a, items still awaiting the Delivery Lead, and the Later pass list |

ADR index rows to add to `docs/README.md` in slice L0:

```
| [0040](adr/0040-course-content-format-and-storage.md) | Course content as imported packages stored as rows | Proposed |
| [0041](adr/0041-learning-progress-and-offline-sync.md) | Learning progress and offline sync on Serwist | Proposed |
| [0042](adr/0042-assessment-storage-and-scoring.md) | Server-authoritative assessments, timed attempts and stage completion | Proposed |
| [0043](adr/0043-certificate-issue-and-verification.md) | Programme certificate and public verification | Proposed |
```

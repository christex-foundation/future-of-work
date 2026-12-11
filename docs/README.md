# SLDTP platform documentation

Skills-to-jobs platform for MoCTI Sierra Leone, on the `christex-foundation/future-of-work` Next.js fork (AGPL-3.0). Checked against `develop` at `b6c208cf6` on 27 Nov 2026.

To launch the app and prove a user path, follow [verify-future-of-work](../.cursor/skills/verify-future-of-work/SKILL.md).

## Start here

| Document | What it answers |
| --- | --- |
| [spec.md](spec.md) | Product spec v0.13. How FoW is built. Internal planning details are removed from this public copy. |
| [architecture/README.md](architecture/README.md) | Diagrams. Update them in the same PR as any architectural change. |
| [architecture/learning/README.md](architecture/learning/README.md) | R1 learning design pack |
| [architecture/spikes/ofl-00-offline-shell.md](architecture/spikes/ofl-00-offline-shell.md) | OFL-00 emulated-device spike for the Serwist shell |
| [architecture/system-context.md](architecture/system-context.md) | People and external systems, current and planned |
| [architecture/components.md](architecture/components.md) | Processes and `src/sldtp/` modules |
| [architecture/data-flow.md](architecture/data-flow.md) | Login, offline sync, domain model, API |
| [architecture/deployment.md](architecture/deployment.md) | Where it runs today, and the self-hosted image |
| [security/secure-coding.md](security/secure-coding.md) | Christex Secure Coding Standard helpers and the deps-approved label |
| [security/secrets-inventory.md](security/secrets-inventory.md) | Starter secrets inventory for S3. Names, owners, stores. No values. |
| [security/s11-checklist.md](security/s11-checklist.md) | S11 account protection. Automated GitHub org lines name the daily org-security-check workflow. |
| [security/semgrep-register.md](security/semgrep-register.md) | Generated Semgrep findings register (false positives, ADR-0028 debt, open Low) |
| [strip-map.md](strip-map.md) | Allowlist strip from Superteam Earn to the SLDTP base. Superseded by ADR-0029. Kept for history. |
| [cleanup/](cleanup/) | Remove-list, keep-guard, and the checker. [ADR-0029](adr/0029-keep-list-cleanup-replaces-allowlist-strip.md). |
| [strip/](strip/) | Security-first triage sample. The allowlist tooling moved to [archive/strip/](archive/strip/). |
| [archive/strip/](archive/strip/) | Archived allowlist, generated ledger, and the Daybreak deletion ledger. Not a CI job. |
| [data-model-final.md](data-model-final.md) | Planned beta model. Live schema is the kept-Earn Postgres baseline (FND-09 7a) |
| [data/](data/) | `schema.prisma`, `inclusion-view.sql`, `orphan-check.mjs` |
| [dev-staging-data.md](dev-staging-data.md) | Synthetic QA seed for local and staging databases |
| [runbooks/restore-staging.md](runbooks/restore-staging.md) | Restore the staging database |
| [runbooks/portability-staging.md](runbooks/portability-staging.md) | Dump staging and restore it onto local Postgres 17 |
| [runbooks/rollback-staging.md](runbooks/rollback-staging.md) | Roll back a staging deployment |
| [runbooks/release-candidate.md](runbooks/release-candidate.md) | Tag a release candidate after staging-perf succeeds |
| [yagni-cuts.md](yagni-cuts.md) | Agreed YAGNI cuts. ToR and bid requirements stay. |
| [adr/](adr/) | Architecture decision records |
| [fork-and-upstream-sync.md](fork-and-upstream-sync.md) | Fork strategy from ADR-0002 |

## Architecture decision records

| ADR | Title | Status |
| --- | --- | --- |
| [0001](adr/0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](adr/0002-fork-code-rules.md) | Fork code rules | Accepted. Amended by ADR-0018 |
| [0003](adr/0003-nextjs-fork-is-the-whole-platform.md) | The Next.js fork is the whole platform | Accepted. G1 pending |
| [0004](adr/0004-hosting-on-prem-primary-cloud-standby-cdn.md) | On-prem primary, cloud standby, CDN for lesson media | Superseded by ADR-0024 |
| [0005](adr/0005-mariadb-prisma-migrations-only.md) | MySQL 8.4 LTS, migrations only, real foreign keys | Engine superseded by ADR-0031 |
| [0006](adr/0006-identity-with-privy-roles-in-sldtp.md) | Privy for identity; emailed-code step-up for admin and hub manager | Accepted. Amended 28 Nov 2026: emailed code only, no TOTP |
| [0007](adr/0007-delete-not-flag-allowlist-strip.md) | Delete, don't flag. Allowlist plus a reachability check | Superseded in part by ADR-0029. Delete, don't flag stays. |
| [0008](adr/0008-no-upstream-merge-weekly-triage.md) | No upstream merge. Weekly triage | Accepted. Amended 11 Dec 2026: Context Next.js pin is on `develop` |
| [0009](adr/0009-src-sldtp-module-boundary.md) | Product code in `src/sldtp/` | Accepted. Six modules; jobs dropped |
| [0010](adr/0010-build-jobs-module-fresh.md) | Build jobs fresh. Rules-based matching | Proposed |
| [0011](adr/0011-offline-learning-service-worker.md) | Offline learning with Serwist and an idb-keyval outbox | Accepted; superseded in part by ADR-0041. OFL-00 shell shipped |
| [0012](adr/0012-i18n-next-intl.md) | next-intl, English and Krio, no locale in the URL | Accepted. Locale routing proposed off |
| [0013](adr/0013-no-queue-no-redis.md) | No queue, no Redis | Superseded by ADR-0022. Mail is Resend |
| [0014](adr/0014-pages-router-only.md) | Pages Router only | Accepted |
| [0015](adr/0015-content-and-text-as-markdown.md) | Markdown and textareas | Proposed |
| [0016](adr/0016-privacy-audit-and-data-residency.md) | Consent, audit log, named exceptions | Proposed |
| [0017](adr/0017-privy-saas-identity-and-data-residency.md) | Privy holds learner identity outside the data centre | Proposed |
| [0018](adr/0018-amend-0002-lighter-fork-tooling-advisories-always-checked.md) | Amend ADR-0002. Advisories always checked | Accepted |
| [0019](adr/0019-future-of-work-project-stack.md) | Future of Work project stack | Accepted |
| 0020 | Journey tests and thin Vitest | Skipped. Record lives on unmerged PR #8 and is not in this tree |
| [0021](adr/0021-app-env-helper.md) | Read APP_ENV and the site URL once | Accepted |
| [0022](adr/0022-redis-optional-in-memory-fallback.md) | In-memory cache and rate limits when Upstash is unset | Accepted. Amended 8 Dec 2026: staging and production require Upstash. Vercel key is the first `x-vercel-forwarded-for` hop |
| [0023](adr/0023-baseline-security-headers.md) | Baseline security headers | Accepted |
| [0024](adr/0024-cloud-first-hosting-portable-docker.md) | Cloud-first hosting, portable to a self-hosted data centre | Accepted. Engine superseded by ADR-0031 |
| [0025](adr/0025-postgres-tls-verify.md) | Postgres TLS is verified in the pool config | Accepted |
| [0026](adr/0026-json-logs-and-request-ids.md) | JSON logs and request ids | Accepted |
| [0027](adr/0027-sentry-eu-server.md) | Sentry on the EU ingest, server only | Accepted. Amended for the client error beacon and PLT-25 scrubber |
| [0028](adr/0028-data-access-layer.md) | All database access goes through `src/lib/server/data` | Proposed |
| [0029](adr/0029-keep-list-cleanup-replaces-allowlist-strip.md) | Keep-list cleanup replaces the allowlist strip | Accepted |
| [0030](adr/0030-payment-recording-in-our-database.md) | Payment recording in our own database | Accepted. A Payment table is an additive migration after this baseline |
| [0031](adr/0031-neon-postgres-with-prisma-adapter-pg.md) | Neon Postgres with `@prisma/adapter-pg` | Accepted |
| [0032](adr/0032-baseline-schema-rules.md) | Baseline schema rules | Accepted |
| 0033 | — | Skipped. Not in this tree yet |
| 0034 | — | Skipped. Not in this tree yet |
| 0035 | — | Skipped. Not in this tree yet |
| 0036 | — | Skipped. Not in this tree yet |
| [0037](adr/0037-ai-help.md) | AI help for task writing and review | Accepted |
| [0038](adr/0038-weight-budget-and-load-on-intent.md) | Weight budget and load on intent | Accepted |
| [0039](adr/0039-csp-method.md) | CSP on the Pages Router without `unsafe-inline` | Accepted (CTO, 7 Dec 2026) |
| [0040](adr/0040-course-content-format-and-storage.md) | Course content as imported Markdown and JSON packages, stored as database rows | Proposed |
| [0041](adr/0041-learning-progress-and-offline-sync.md) | Learning progress and offline sync on the Serwist shell | Proposed |
| [0042](adr/0042-assessment-storage-and-scoring.md) | Server-authoritative assessments, timed attempts and stage completion | Proposed |
| [0043](adr/0043-certificate-issue-and-verification.md) | Programme certificate with a random serial and a public verify page | Proposed |
| [0044](adr/0044-typescript-strict-ratchet.md) | TypeScript strict flags and a falling suppression ratchet | Accepted |
| [0045](adr/0045-api-cache-private-no-store.md) | API responses default to private, no-store | Accepted |
| [0046](adr/0046-staging-mail-capture.md) | Staging mail capture in resend_logs | Accepted |
| [0047](adr/0047-main-merges-from-release-or-hotfix.md) | Only `release/*` and `hotfix/*` merge into `main` | Accepted |
| [0048](adr/0048-daily-org-security-check.md) | Daily org security check via a GitHub App | Accepted |

The draft ADR-0018 was not copied. The copy already in this repository is the one that applies. Numbers without a file are rows marked Skipped, with a reason. 0020 is the journey-tests record on PR #8. 0025 is in this tree (Postgres TLS). 0033 through 0036 are not in this tree yet. 0038 is in this tree. 0040 through 0048 are in this tree.

### Reconciliation with the 15 ADRs planned in `engineering-plan.md` §10

| Plan ADR | Now |
| --- | --- |
| 001 Single Next.js platform, Moodle as contingency | ADR-0003 |
| 002 Fork policy | ADR-0002 for code rules, ADR-0008 for no-merge |
| 003 Session and auth | ADR-0006 and ADR-0017 |
| 004 Hosting | ADR-0004, superseded by ADR-0024 |
| 005 Data model and `src/sldtp/` | ADR-0005 and ADR-0009 |
| 006 Content and video | Media in ADR-0004, content format in ADR-0015 |
| 007 Assessment | Dropped as its own ADR. Scoring is in ADR-0011 and [data-flow](architecture/data-flow.md) |
| 008 Certificates | Dropped as its own ADR. A library choice, recorded with the data model |
| 009 Languages | ADR-0012 |
| 010 Offline | ADR-0011 |
| 011 Accessibility | Process, not an ADR |
| 012 Mail, no queue | ADR-0013 |
| 013 Licensing | Merged into ADR-0008 |
| 014 Matching | Merged into ADR-0010 |
| 015 Privacy | ADR-0016 |
| (new) | ADR-0007, ADR-0014, ADR-0018, ADR-0019 |

## Diagrams

Diagrams are Mermaid in the architecture documents, so GitHub renders them in the pull request that changes them. The rule is in [architecture/README.md](architecture/README.md).

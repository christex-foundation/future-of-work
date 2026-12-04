# ADR-0032: Baseline schema rules

- Status: Accepted
- Date: 2026-12-02
- Deciders: David Ogoo (Christex), CTO
- Relates to: [ADR-0005](0005-mariadb-prisma-migrations-only.md) (amends the baseline section only), [ADR-0030](0030-payment-recording-in-our-database.md), [ADR-0031](0031-neon-postgres-with-prisma-adapter-pg.md)
- Spec: v0.11 / v0.13 decision 48

0032 is the number the CTO fixed for this decision. 0019, 0020, 0025, 0029 and 0031 are not used here.

## Context and problem statement

The inherited Earn schema is a MySQL-era 42-model tree with emulated relations. FoW starts empty on Neon Postgres. The baseline is the kept Earn schema plus the learning tables plus a few new tables, with real foreign keys and snake_case names (FND-09).

## Decision outcome

**41 tables:** 21 kept Earn models + `Payment` + 14 learning tables (`Hub`, `Skill`, `UserSkill`, `Course`, `CourseSkill`, `Lesson`, `Quiz`, `Question`, `Enrolment`, `LessonProgress`, `QuizAttempt`, `Certificate`, `Attendance`, `AuditLog`) + 5 new (`CohortMember`, `HubStaff`, `CourseStaff`, `Placement`, `Report`). `PracticeResult` and `ProgressEventReceipt` stay out; they arrive later as additive migrations (R-18).

- **Real foreign keys.** `relationMode = "foreignKeys"`. Every relation has an explicit `onDelete`. Every foreign-key column has a supporting index.
- **snake_case maps.** `@@map` / `@map` in the database; Prisma Client names stay camelCase. `"user"` is quoted in raw SQL (reserved word).
- **Lower-case storage.** `email`, `username`, slugs and `referralCode` are stored lower-cased (PR 6 helper) and checked with `CHECK (col = lower(col))`. Opaque unique keys (`privyDid`, `Certificate.serial`, hashes, tokens, ids) are not lower-cased.
- **String ids** (uuid / cuid) except `AuditLog.id` (`BigInt` autoincrement).
- **Enums** stay Prisma names. Values stay as written. `User.role` stays Earn's string values (`GOD`, `USER`, …).
- **Migrations only.** Expand, then contract. CI applies `prisma migrate deploy` to empty Postgres 17, then `migrate diff --from-migrations --to-schema --exit-code`. `prisma db push` is not used.
- **Nothing is carried over** from the interim MySQL database.
- **`Comment.refId` is not a foreign key.** It points at a bounty, a submission or a PoW depending on `refType`. Pin and comment-count helpers look the parent up in application code.
- **`Quiz.kind`** (`PLACEMENT`, `STAGE`, `COURSE`, `PRACTICE`, default `COURSE`) is in this baseline (spec v0.13 decision 48). One-quiz-per-course unique is dropped so practice quizzes can coexist. Programme and Track are labels, not tables. Stage is `Course.stage`. Module is `Lesson.section`.
- **`Report`** is the spec shape: `kind` (`LISTING`, `SPAM_DISPUTE`, `PERSON`), `status` (`OPEN`, `REVIEWING`, `RESOLVED`, `DISMISSED`), optional reporter / target / submission links, `resolvedById` / `resolvedAt`. No queue UI.
- **`SetNull`** is used only where losing the pointer is acceptable: `Report.resolvedById`, `Agent.claimedByUserId`, `User.currentSponsorId`, `Bounties.templateId`, `emailLogs.userId`, `Submission.agentId`, `UserSkill.courseId`, `UserSkill.endorsedById`.
- **User erasure** anonymises the `User` row; it never hard-deletes it. Nothing in this PR deletes users.

### Unique text columns

Lower-cased by rule: `user.email`, `user.username`, `user.referral_code`, `sponsors.slug`, `bounties.slug`, `bounties_templates.slug`, `hub.slug`, `skill.slug`, `course.slug`. Also `unsubscribed_email.email` and `blocked_email.email` (email keys).

Opaque ids or keys (not lower-cased): `user.privy_did`, `token_metadata.token_symbol`, `token_metadata.mint_address`, `sponsors.name`, `agent.api_key_hash`, `agent.claim_code_hash`, `user_invites.token`, `certificate.serial`, `lesson_progress.client_id`, `quiz_attempt.client_id`, `payment.external_ref`, `cohort_member.user_id`.

### onDelete policy

- **Cascade** for join and progress rows: `UserSkill`, `CourseSkill`, `Enrolment`, `LessonProgress`, `QuizAttempt`, `Attendance`, `CohortMember`, `HubStaff`, `CourseStaff`, `UserSponsors`, `UserInvites`, `EmailSettings`, `Scouts`, `SubscribeBounty`, `ProPerks` (no parent), `Agent` (from its `User`), `Comment` replies, `TalentRankings`.
- **Restrict** for evidence: `Certificate`, `Submission`, `Payment`, `Placement`, `CreditLedger`, `AuditLog`, `Report` links, `Bounties` → `Sponsors`.
- **SetNull** as listed above.

The generated relation table is in [data-model-final.md](../data-model-final.md).

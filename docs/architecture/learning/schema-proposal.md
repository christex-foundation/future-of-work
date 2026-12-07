<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# R1 learning schema proposal

- Status: Proposed. Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Scope: journeys J14, J15 (O1–O5, O12) and J16 (STG-04 stub)
- Fragment: [learning-schema.md](learning-schema.md). Checked with `prisma validate` (Prisma 7) after appending it to the `develop` schema with the `User` back-relations added. `prisma migrate diff --from-empty` gives 18 new tables and 28 new foreign keys.
- Decisions it implements: ADR-0040 (content), ADR-0041 (progress and sync), ADR-0042 (assessments), ADR-0043 (certificates)

## 1. Where this sits

`develop` holds the 22-table Earn baseline (ADR-0032). ADR-0032 moved the learning tables, `CohortMember`, `HubStaff`, `CourseStaff`, `Placement` and `AuditLog` to later additive migrations ("PR 7c"). None of them has landed. This proposal is the **learning part** of that work. It replaces the learning section of `docs/data-model-final.md` and the old target in `docs/data/schema.prisma`.

Because nothing has landed, the tables go in at their final shape. Spec §19.5 describes `LessonProgress.clientId`, `QuizAttempt.clientId`, `overLimit` and `answeredAt` as columns to drop. They are never created, so no `-- contract:` migration is needed.

## 2. Tables

| Table | Purpose | Items |
| --- | --- | --- |
| `course` | One course. `stage` is the Stage. `track` labels a Stage 3 track. `version` is bumped on publish | COU-01, STG-01, LOC-03 |
| `lesson` | Ordered lesson. `section` is the required module label (spec v0.13: no Module table; import rejects a missing or empty section). Markdown body, provider-neutral media keys, offline renditions with byte sizes, `contentHash` | COU-01, COU-03, COU-04, OFL-02a, OFL-02b |
| `course_skill` | Taxonomy tags on a course | SKL-01 |
| `quiz` | `kind` is PLACEMENT, STAGE or PRACTICE. Pass mark, attempt limit, time limit and placement cut scores | QUZ-01, QUZ-05, STG-02, STG-03, GAP-08, OFL-04 |
| `question` | Single-choice question. The answer key is a column that client-facing selects never read, except for PRACTICE bundles. Optional remediation lesson | QUZ-01, QUZ-02, STG-03 |
| `quiz_attempt` | Online attempt with server times, the session hash, the served order (questions and choices, shuffled per attempt), autosaved answers, score and void fields. Status STARTED, SUBMITTED, EXPIRED_SCORED or VOIDED | QUZ-03, QUZ-06, OFL-05b, GAP-08, D23 |
| `enrolment` | Learner in a course. Source SELF, HUB_STAFF or ADMIN. No hub column (spec §5: hub reports join `CohortMember`) | COU-02, CAT-03 |
| `lesson_progress` | Completion and resume point per learner and lesson | COU-05, OFL-03b |
| `progress_event_receipt` | Idempotency record for each synced event. Purged after 90 days | OFL-03b |
| `practice_result` | One row per offline or online practice result. Nothing reads it for results | OFL-04 |
| `learner_programme` | One row per learner, created on first enrolment or placement. It is the learner lock: every programme-changing transaction starts with `SELECT … FOR UPDATE` on it. Stage 3 track (locked at the first Stage 3 attempt), placement start stage, extra-time allowance, programme completion | STG-01, STG-02, GAP-08 |
| `stage_unlock` | One row per learner and stage, written once when that stage's summative first becomes unlocked. `unlocked_at` is never cleared. Adding, archiving or versioning content must not remove it, and must not undo a pass, a stage completion or a certificate | STG-03, QUZ-03 |
| `stage_completion` | One row per learner and stage, PASSED or PLACED, with the attempt that did it | QUZ-04, STG-02, STG-03 |
| `self_assessment` | DigComp 2.2 pre and post self-assessment | STG-05 |
| `portfolio_submission` | STG-04 stub: links and a staff pass or fail. A new row after a FAIL, with no cap in R1 | STG-04 (stub), J16 |
| `certificate` | One per learner and programme. Random serial, holder-name snapshot, revoke and reissue on the same row | CRT-01 to CRT-05 |
| `skill`, `user_skill` | Taxonomy and verified skills (owned by `skills`) | SKL-01, OPP-06, S2J-03 |

## 3. Relations to `User`

Every learner-owned table points at Earn's `User.id` (uuid string). There is no LEARNER role (spec §2). A learner is any talent user. `onDelete` follows ADR-0032:

- **Restrict** for evidence and progress: attempts, stage unlocks, stage completions, enrolments, lesson progress, programme, self-assessment, portfolio, certificates. The `User` row is never hard-deleted (erasure anonymises it), so Restrict costs nothing and stops accidental loss.
- **Cascade** only for `progress_event_receipt`, `practice_result` and `user_skill`. None of these is evidence.
- **SetNull** only for `enrolment.enrolled_by_id` and `question.remediation_lesson_id`.

Staff pointers (`voided_by_id`, `marked_by_id`, `enrolled_by_id`) are `User` ids. Who may set them is checked in `src/lib/server/data`, not by foreign keys to `HubStaff`. Every staff data function takes the auth context and checks that the learner is a `CohortMember` of a hub the caller staffs (or that the caller is an admin). Each function has a refusal test.

## 4. Keys, indexes and constraints

- **Ids** are cuid. `progress_event_receipt.client_event_id` and `practice_result.client_event_id` are `uuid`. The device makes them as UUIDv7 with a small helper in the learning module, with no new dependency.
- **Lower-case slugs:** `course.slug`, `lesson.slug`, `quiz.slug` get `CHECK (slug = lower(slug))`, as ADR-0032 does for the kept slugs. `course.track`, `quiz.track` and `learner_programme.track` are lower-case track slugs with `CHECK (track = lower(track))`.
- **Partial uniques and checks**, written by hand in the migration SQL because Prisma cannot express them:
  - `quiz_attempt (user_id, quiz_id) WHERE status = 'STARTED'`: at most one open attempt.
  - `question (quiz_id, key) WHERE archived_at IS NULL`: one live question per key.
  - `quiz (stage, coalesce(track, '')) WHERE kind = 'STAGE' AND published AND archived_at IS NULL`: one live summative per stage and track.
  - Per-kind `CHECK`s on `quiz` (see the comments in the fragment).
  - `CHECK (extra_time_percent BETWEEN 0 AND 50)`, `CHECK (score BETWEEN 0 AND 100)`, `CHECK (pass_mark BETWEEN 1 AND 100)`.
  - `CHECK (time_limit_sec BETWEEN 60 AND 14400)`, and `CHECK (kind = 'PRACTICE' OR time_limit_sec IS NOT NULL)`. There is no default time limit; import also rejects a PLACEMENT or STAGE quiz without one.
  - `portfolio_submission (user_id) WHERE status = 'SUBMITTED'`: at most one awaiting marking.
  - `CHECK (char_length(btrim(lesson.section)) > 0)`: every lesson belongs to a module.
  - Prisma 7.10.1 ignores these in `migrate diff`, so L2's database tests assert that each exists.
- **Concurrency** (ADR-0042):
  - Every programme-changing transaction starts with `SELECT … FROM learner_programme WHERE user_id = $1 FOR UPDATE`. This prevents the Stage 3 write skew at READ COMMITTED.
  - Submit, autosave, expiry finalisation, void, portfolio mark, revoke and reissue are each one compare-and-set `UPDATE … WHERE <expected state> RETURNING`. Zero rows means re-read and return the stored result, or refuse.
  - `quiz_attempt (user_id, quiz_id, attempt_no)` is unique. A concurrent Start that hits `23505` re-reads and returns the live attempt.
  `stage_unlock (user_id, stage)`, `stage_completion (user_id, stage)` and `certificate (user_id, programme)` are primary or unique keys, so a retried transaction cannot write twice. `stage_unlock` is INSERT only for the app role.
- **Hot paths:**
  - The first unlock check reads `lesson_progress` by `(user_id)` through the PK, joined to `lesson (course_id)` and grouped by `lesson.section`. After that, Start reads `stage_unlock (user_id, stage)`.
  - Roster and score exports read `quiz_attempt (quiz_id, status)` and `stage_completion (stage, completed_at)`.
  - The receipt purge reads `progress_event_receipt (received_at)`.

## 4a. Which completion rule applies where

| Unit | Completes when | Stored in |
| --- | --- | --- |
| Lesson | The learner marks it complete (union rule, ADR-0041) | `lesson_progress.completed_at` |
| Module (`lesson.section`; required and non-empty; no Module table) | In R1 no module has its own assessment, so a module is complete at `ceil(0.8 × its live lessons)`. `0.8` is one config value, with no special case for small modules. A module that later gets its own assessment completes when that assessment is passed. Computed from `lesson_progress`, not stored | none |
| Course | Its stage is PASSED (or PLACED) | `enrolment.completed_at` |
| Stage summative unlock | Every module in the learner's enrolled courses for that stage is complete (Stage 3: only the courses of the learner's track). The first time this is true, a `stage_unlock` row is written once under the learner lock. After that, eligibility follows the row, not a fresh module count. Adding, archiving or versioning content never deletes or updates the row, and never undoes a pass, a stage completion or a certificate (ADR-0042) | `stage_unlock` |
| Stage | Summative passed (Stage 3: summative and portfolio both passed) or placed past | `stage_completion` |
| Programme | Stage 3 complete and every stage before the placement start stage complete | `learner_programme.completed_at`, `certificate` |



- **Content is versioned at course level** (ADR-0040). Import updates `lesson` rows in place and bumps `course.version` in the same transaction as any lesson or practice-quiz change. Each lesson carries `content_hash`, so a device re-downloads only the lessons that changed.
- **Never hard-delete content that learners have touched.** A lesson that leaves the course gets `archived_at`. Sync then answers `ignored` for it. Courses and quizzes are archived the same way.
- **Questions are immutable once served.** An edited question archives the old row and inserts a new one. `quiz_attempt.served_order` and `answers` still resolve to the exact rows the learner saw.
- **Attempts, stage completions and certificates are never deleted.** A void or a revocation is a column change. The audit row comes from the database trigger (section 7).

## 6. Personal data

| Data | Where | Rule |
| --- | --- | --- |
| Name | `certificate.holder_name` (snapshot) | Shown on the public verify page and the printable certificate page only (CRT-03). Erasure revokes the certificate and replaces the name with a configurable placeholder. The verify page then shows "not valid" (Delivery Lead, 7 Dec 2026) |
| Learning activity | progress, attempts, practice, stage, self-assessment | Linked to `User.id` only. No email, phone, NIN, gender or disability in any learning table |
| Session | `session_hash` | SHA-256 of the auth session id. Never the token |
| Portfolio links | `portfolio_submission.items` | Learner-supplied URLs. https only, at most 10, shown to hub staff and admins |
| Extra time | `learner_programme.extra_time_percent` | An accommodation figure, not a disability record. The column default is 0 (learners without a grant get no extra time). 25% is the standard accommodation grant when staff set one; 50% is the maximum (CHECK). Confirmed by the CTO, 7 Dec 2026. Changes are audited by trigger. It is never derived from `disabilityWgss` or any disability data (ADR-0016) |

Inclusion breakdowns (REP-01) come from `CohortMember` through the `InclusionReport` view, owned by `hubs` and `admin/reporting`. Learning tables never copy demographic fields. The device stores no personal data beyond the internal id and display name (spec §19.9).

## 7. Audit log

### 7.1 Column changes: database triggers

Audit of these columns does not depend on application code, which the app role could skip. AFTER UPDATE triggers write one `audit_log` row whenever an audited column changes:

| Table | Audited columns | `action` |
| --- | --- | --- |
| certificate | `revoked_at` (revoke), `reissued_at` (reissue), `holder_name` | `learn.certificate.revoke`, `.reissue`, `.holder_name` |
| quiz_attempt | `status` to VOIDED (with `void_reason`, `voided_by_id`) | `learn.attempt.void` |
| learner_programme | `extra_time_percent`, `track` | `learn.accommodation.set`, `learn.track.set` |
| portfolio_submission | `status` | `learn.portfolio.mark` |
| course | `published`, `version`, `archived_at` | `learn.course.publish`, `.version`, `.archive` |

The trigger function is designed in P1 (AUT-08) and reused here:

- It is `SECURITY DEFINER`, owned by the migration role, with `SET search_path = pg_catalog, public` pinned on the function.
- The actor comes from `current_setting('app.actor_id', true)`. Every audited transaction runs `SET LOCAL app.actor_id = '<user id or system>'` first. The `withActor(ctx, tx)` helper in `src/lib/server/data` does this.
- If `app.actor_id` is unset or empty, the function raises an exception, so the UPDATE fails closed.
- It writes the old and new values of the audited columns only. `meta` never holds email, phone or answers. `holder_name` changes record that the name changed, not the name.
- The app role keeps INSERT only on `audit_log` (handbook). The trigger runs as its owner, so it does not need more than that.

### 7.2 Inserts and reads: application audit

Events that are not column updates write an `audit_log` row in the same transaction, through the `platform` audit helper:

- `learn.course.import` (with counts);
- `learn.enrol.cohort` (one row per batch, with counts);
- `learn.certificate.issue`;
- `learn.portfolio.submit`;
- `learn.export.scores`, and every staff or admin read of a named learner's record.

`meta` never holds email, phone, names or answers (data-model-final §2.2).

## 8. Database grants (for the PR 25 migration guard and the role test)

The learning migrations are additive only: CREATE TABLE, CREATE INDEX, ADD CONSTRAINT, CREATE TRIGGER and GRANT. None contains DROP, RENAME or a type change, so `scripts/ci/check-migrations.mjs` passes with no `-- contract:` marker.

The handbook rule is that the app role is NOLOGIN and holds grants, and a post-migrate step creates the login role. ADR-0032 moved the AuditLog grants and the real-role database test to "the PR that first adds those tables". That is the platform audit slice (AUT-08), which must land first (slices.md P1). The learning migrations add:

| Table | App role | Reporting role |
| --- | --- | --- |
| course, lesson, course_skill, quiz, question, skill | SELECT, INSERT, UPDATE | SELECT |
| enrolment, lesson_progress, learner_programme, stage_completion, self_assessment, portfolio_submission, quiz_attempt, certificate, user_skill | SELECT, INSERT, UPDATE | SELECT |
| stage_unlock | SELECT, INSERT (no UPDATE or DELETE) | SELECT |
| practice_result | SELECT, INSERT | SELECT |
| progress_event_receipt | SELECT, INSERT, DELETE (90-day purge only) | none |
| course_skill | also DELETE (re-import replaces tags) | |
| audit_log | INSERT only (no SELECT, UPDATE or DELETE) | SELECT |

The app role gets no DELETE on evidence tables (attempts, stage completions, certificates, enrolments, progress). The UAT-01 synthetic purge runs under a separate maintenance role after a snapshot, as the build plan says. It does not use the app role. The role test, extended in slice L1, asserts the following:

- The app role cannot DELETE from `certificate` or `quiz_attempt`.
- The app role cannot UPDATE or DELETE `stage_unlock`.
- The app role cannot SELECT `audit_log`.
- An UPDATE of an audited column without `app.actor_id` fails, and with it writes exactly one `audit_log` row.
- Each partial unique and CHECK in section 4 exists.
- The reporting role cannot write.

## 9. Deferred (not in R1)

| Deferred | Why | Lands with |
| --- | --- | --- |
| `CourseStaff` | Only course Q&A (GAP-06, R3) needs it | GAP-06 |
| `Attendance`, `Course.minAttendanceDays` | Owned by `hubs` (ATT items). Not a learning completion rule in R1 | ATT slice |
| Quiz kind COURSE, multiple-select, pools | COURSE left out by CTO ruling (Q6). QUZ-07 is R3. D4 is single choice only. Shuffling per attempt is in R1 (`served_order`) | QUZ-07 |
| Rubric criteria, moderation, portfolio files, a resubmission cap | STG-04 full is R4. R1 allows resubmission after a FAIL with no cap | STG-04 |
| `UserSkill.endorsedById` / HUB_ENDORSED writes | No R1 item writes it | Hub endorsement item |
| Short answer and assignments | GAP-08 short answer is "if the curriculum needs it" | GAP-08 (assignments) |
| Open Badges | CRT-08, only if MoCTI approves | CRT-08 |
| Pack manifest and hub fleet tables | Lane H (ADR-0033, ADR-0034) | HUB-CS-01, HUB-CS-04 |
| Hub CSV and admin result recording (spec §19.6) | Delivery Lead: no hub or admin path records results in R1 | R3 candidate |
| Offline analytics (OFL-03d) | Moved with journey O11 (CTO ruling) | R3 |

## 10. Prerequisites owned by other modules

| Prerequisite | Owner | Needed by |
| --- | --- | --- |
| `AuditLog` table, app and reporting roles, real-role test, the audit trigger function and `withActor` (section 7.1) | `platform` (AUT-08) | L1 onward: every audited column and action |
| `Hub`, `HubStaff`, `CohortMember` | `hubs` (HUB-01 to HUB-03) | CAT-03, void, portfolio marking, track and accommodation routes, REP-01 |
| `requireUser` / `requireHubStaff` / `requireAdmin` with `sessionId` and hub scope in the context | `auth` (facade, spec §7) | All learner and staff routes. Assessments bind to `sessionId` |
| Shared rate limiter. Upstash is already the shared store, so no new slice is needed | `platform` (existing) | All rate-limited learning routes |
| Media key to URL helper | `platform` | COU-04, OFL-02a, OFL-02b |

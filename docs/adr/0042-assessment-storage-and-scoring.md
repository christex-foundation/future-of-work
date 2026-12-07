<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# ADR-0042: Server-authoritative assessments, timed attempts and stage completion

- Status: Proposed
- Review: Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Date: 2026-12-07
- Deciders: CTO, Delivery Lead, tech lead
- Relates to: ADR-0040, ADR-0041, ADR-0043, ADR-0006 (roles and step-up), ADR-0016 (inclusion data); spec §19.6, §19.11 O4–O5; Scope D20, D23, D24
- Serves: QUZ-01 to QUZ-06, STG-02, STG-03, STG-04 (stub), STG-05, GAP-08 (timed tests, inside OFL-05b), OFL-05b, COU-05, SKL-01, TST-10

## Context and problem statement

Several things constrain this design:

- The placement test, stage summatives, the Stage 3 portfolio and certificates are online only (D20).
- An expired attempt counts unless hub staff void it (D23).
- Timed tests need a countdown, auto-submit and extra time for learners who need it (GAP-08).
- Device clocks cannot be trusted (D12).

We need storage and scoring rules that keep answer keys off devices, survive dropped connections and concurrent requests, and complete stages exactly once.

## Decision drivers

- The answer key never leaves the server for graded quizzes
- Server time decides start, expiry and grace
- An attempt belongs to the session that started it
- Exactly once under retries, double submits and concurrent transactions at READ COMMITTED
- Fewest tables: answers stored as JSON (data-model decision C4)

## Considered options

1. **Online attempt rows**, scored on submit or finalised on read. All writes are compare-and-set, and programme changes are serialised on a learner lock row.
2. **Signed offline attempts scored at sync** (ADR-0011). Rejected by D20.
3. **A per-answer table and a scheduled expiry job.** This adds more rows and a scheduler we do not run (ADR-0022).

## Decision outcome

Option 1.

**Quiz kinds**

- PLACEMENT: one attempt; cut scores map the score to a start stage.
- STAGE: pass mark 60% by default, set per quiz; two attempts (the first and one re-attempt).
- PRACTICE: bundled with its keys and never counted.

COURSE is not in R1 (CTO ruling). `timeLimitSec` is required on PLACEMENT and STAGE quizzes and must be between 60 s and 4 h (CHECK). There is no default.

**Learner lock**

- `learner_programme` is created on first enrolment or placement.
- Every programme-changing transaction starts with `SELECT … FROM learner_programme WHERE user_id = $1 FOR UPDATE`. This covers start, submit, expiry finalisation, void, portfolio submit and mark, the track change, and revoke and reissue.
- This serialises the Stage 3 summative pass and the portfolio PASS, so the later of the two sees the earlier and completes the stage.
- Writing `stage_unlock` also runs under this lock.

**Stage unlock (Q2a, accepted by the CTO 7 Dec 2026)**

A stage summative unlocks when every module in the learner's enrolled courses for that stage is complete. Stage 3 counts only the courses on the learner's track. The previous stage must already be complete (PASSED or PLACED).

A **module** is a `lesson.section`. The field is required; import rejects a course with any lesson that has no section, or an empty one after trim (ADR-0040). There is no Module table.

A module with no assessment of its own is complete at `ceil(0.8 × its live lessons)`. `0.8` is one config value, with no special case for small modules. In R1 no module has its own assessment (COURSE quizzes are out), so this is the only rule. If a module later gets an assessment, that module completes when the assessment is passed. Module completion is computed from `lesson_progress` grouped by `lesson.section`. Nothing is stored for it.

**No re-locking.** Adding, archiving or versioning content must never lock a stage test that was already unlocked, and must never undo a pass, a stage completion or a certificate.

This is recorded in a `stage_unlock` table, one row per `(user_id, stage)`, with `unlocked_at`. The row is inserted once, under the learner lock, the first time the module rule is true (on Start, on the learner snapshot, or at the end of a sync batch). `INSERT … ON CONFLICT (user_id, stage) DO NOTHING`. The app role has INSERT and SELECT only, so it cannot update or delete the row (the UAT-01 synthetic purge runs under the maintenance role).

After the row exists, Start does not re-compute module completion: the row is the unlock. A later import that adds a lesson to a previously complete module leaves the row, and the learner can still start.

A table, not a column, because:

- it has the same shape as `stage_completion` (one row per learner and stage);
- the primary key enforces "written once";
- a column on `stage_completion` would record the pass or placement, not the unlock;
- three timestamps or a JSON field on `learner_programme` would be weaker and harder to query.

**Start** (`POST /api/learn/assessments/:quizId/start`, live session only)

1. Lock the learner row.
2. Finalise any STARTED attempt past `expires_at`.
3. If a live STARTED attempt exists, return it to the same `session_hash`. Any other session gets `SESSION_MISMATCH` (409).
4. Check eligibility:
   - **Placement** is allowed only while the learner has no STAGE attempt and no `stage_completion` row, and at most once, so a failed Stage 1 cannot be skipped by taking placement afterwards.
   - **Stage summative** needs: the previous stage complete (PASSED or PLACED); a `stage_unlock` row for that stage (inserted under the lock if the module rule is now true and no row exists); and attempts used (SUBMITTED + EXPIRED_SCORED) below `maxAttempts`.
5. Insert the attempt. `attemptNo` is the highest existing number plus one. It also stores:
   - `expires_at = now() + timeLimitSec × (100 + extra_time_percent) / 100`;
   - `served_order` (questions and their choices, shuffled per attempt);
   - `session_hash`.
6. If a concurrent Start hits unique violation `23505`, re-read and return the live attempt rather than a 500.
7. The first Stage 3 attempt sets `track_locked_at`.
8. Return the questions and choices in `served_order` without keys, plus `expires_at` and the server `now`.

**Autosave** (`PUT …/attempts/:id/answers`)

While the learner is online, answers are saved as they are given with:

```sql
UPDATE quiz_attempt SET answers = $4, answers_saved_at = now()
WHERE id = $1 AND user_id = $2 AND session_hash = $3
  AND status = 'STARTED' AND now() <= expires_at
```

Answers are never written to IndexedDB.

**Submit** (one compare-and-set)

```sql
UPDATE quiz_attempt SET status = 'SUBMITTED', answers = $4, score = $5, passed = $6, submitted_at = now()
WHERE id = $1 AND user_id = $2 AND session_hash = $3 AND status = 'STARTED'
  AND now() <= expires_at + interval '120 s'
RETURNING …
```

- The score is computed over `served_order` before the UPDATE.
- Zero rows means re-read: a stored SUBMITTED or EXPIRED_SCORED result is returned unchanged. A double submit can never overwrite a stored fail with a pass. Anything else is refused (`SESSION_MISMATCH` or `ATTEMPT_EXPIRED`).

**Expiry: finalise on read**

An attempt is scored as `EXPIRED_SCORED` only once it is past `expires_at` plus the 120 s grace (CTO, 7 Dec 2026). Any read, Start or Submit that finds an attempt in that state runs the same compare-and-set:

```sql
UPDATE … SET status = 'EXPIRED_SCORED', score = …, passed = …
WHERE … AND status = 'STARTED' AND now() > expires_at + interval '120 s'
```

- The score comes from the autosaved answers.
- The attempt counts unless it is voided (D23).
- A late submit inside the 120 s grace wins once, because both writes need `status = 'STARTED'`. A read during the grace does not finalise the attempt, so it cannot beat a late submit.

**Void**

Hub staff of the learner's cohort hub (or an admin for a non-cohort learner) can void an EXPIRED_SCORED attempt with a reason. The update is `UPDATE … SET status = 'VOIDED' WHERE id = $1 AND status = 'EXPIRED_SCORED' RETURNING`. A voided attempt does not count. The audit row comes from the database trigger (P1). Hub scope is checked in `src/lib/server/data`. There is no hub or admin path to record a result in R1. The §19.6 hub CSV and admin result paths are R3 candidates.

**Results**, in the same transaction, through `completeStageIfReady`:

- **Placement:** writes `stage_completion` with via PLACED for each skipped stage, and sets `start_stage`.
- **Stage pass:** writes `stage_completion` with via PASSED, sets `completed_at` on the learner's enrolments in that stage, and writes `user_skill` (source COURSE) only for the passed stage's courses.
- **Stage fail:** returns the remediation lessons for the questions the learner got wrong.
- **Stage 3:** completes when both the Stage 3 summative and the portfolio have passed, whichever comes last.
- **Certificate:** a learner who has a completion row for Stage 3 and for every stage before their placement start stage gets the certificate (ADR-0043). A learner placed into Stage 3 who passes Stage 3 is certified without Stages 1 and 2 (Delivery Lead, 7 Dec 2026). Verified skills cover only the stages actually passed.

**Portfolio (STG-04 stub)**

- Links only. Hub staff mark it pass or fail with one compare-and-set on `status = 'SUBMITTED'`.
- After a FAIL the learner may resubmit. Each resubmission is a new row with the next `attempt_no` and no cap in R1. A new row is refused while one is SUBMITTED or after a PASSED.

**Timed UI**

- The countdown runs from the server's `expires_at` minus its `now`, never from the device clock, and auto-submits at zero.
- Extra time is `extra_time_percent`, from 0 to 50 (CHECK). The column default is 0, so learners without a grant get no extra time. 25% is the standard accommodation grant when staff set one; 50% is the maximum. Confirmed by the CTO, 7 Dec 2026. Changes are audited by trigger. It is never derived from disability data (ADR-0016).

**Self-assessment (STG-05)**

One row per phase (PRE, POST). The instrument is versioned JSON. It never gates anything.

### Consequences

- Good: answer keys stay server-side. No scheduler is needed. Every result can be reproduced from the attempt row and its served order. Exactly-once comes from compare-and-set and unique keys.
- Bad: one row lock per learner serialises that learner's programme changes. That is cheap, since a learner rarely acts in parallel.
- Bad: session binding needs the auth facade to expose a session id. A learner whose session rotates mid-attempt is refused and needs a void.

### Confirmation

API tests (QUZ-06, TST-10):

- no response contains `correctChoiceId` for PLACEMENT or STAGE;
- a submit after grace is refused;
- an expired attempt is scored from its saved answers and counts;
- a void restores an attempt;
- another session gets 409;
- concurrent Starts return the one live attempt;
- a double submit keeps the first result;
- placement is refused after any STAGE attempt or stage completion;
- synced completions can write `stage_unlock` and then unlock Start;
- adding a lesson to a module that already unlocked the stage does not re-lock or refuse Start;
- practice never changes a stage;
- the served order makes scoring deterministic.

Two-connection and content-change database tests:

- a summative pass and a portfolio PASS committing together complete Stage 3 once and issue one certificate (L2b, L13);
- a submit racing an expiry read gives exactly one final status (L8);
- adding a live lesson to a module that already unlocked the stage leaves the `stage_unlock` row and does not refuse Start, a stored pass, a stage completion or a certificate (L2b).

<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# ADR-0041: Learning progress and offline sync on the Serwist shell

- Status: Proposed
- Review: Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Date: 2026-12-07
- Deciders: CTO, tech lead
- Supersedes in part ADR-0011 (Accepted). ADR-0011's decision text is not edited. Superseded parts:
  - quiz attempts queued offline and scored at sync, including `overLimit`;
  - the completion rule run at sync (all lessons, quiz passed, `minAttendanceDays` attendance) and certificates and COURSE skills issued at sync;
  - the bundle rule that downloads "questions without answers" for graded quizzes.
  
  Kept: Serwist, `idb-keyval`, versioned lesson caches and the idempotent sync endpoint.
- Relates to: ADR-0040, ADR-0042; spec §19.1–§19.8, §19.11
- Serves: COU-05, OFL-01a–d, OFL-02b–e, OFL-03a–d, OFL-04, OFL-05a, TST-09; journeys J15 O1–O5, O12

## Context and problem statement

R0 PR 19 replaces `next-pwa` with Serwist and `idb-keyval` and ships the app shell. ADR-0011 says quiz attempts are queued offline and scored at sync, and that certificates and skills are issued at sync. David's decision D20 (spec §19) makes graded assessments online only. The handbook does not allow editing an accepted ADR's decision. This ADR records the sync contract that replaces those parts.

## Decision drivers

- A forged or replayed sync can do no more than a learner can do online with one click
- Idempotent under retries, duplicate tabs and flaky links
- A wrong device clock cannot backdate or postdate progress
- Nothing lost on app update, and as little as possible on eviction
- KISS: one key-value outbox and one endpoint

## Considered options

1. **Event outbox in `idb-keyval`, one idempotent `POST /api/learn/sync`, server-side conflict rules.** Lesson events and practice results only.
2. **State snapshot upload** (the client sends its whole progress). Last write wins hides lost events, and payloads grow with course size.
3. **Background Sync only.** iOS lacks it, so it can only be an optimisation.

## Decision outcome

Option 1, as spec §19.5 describes.

- **Event:** `clientEventId` (UUIDv7, the idempotency key), `learnerId`, `type` (`lesson.completed`, `lesson.position`, `practice.result`; nothing else), `courseId`, `courseVersion`, `lessonId` or `quizId`, `occurredAt` (device time), and `positionSec` or `score` + `answers`.
- **Client:** the event is written to the outbox before the UI changes. The outbox flushes on load, `online`, `visibilitychange` and Background Sync where present. It sends batches of 100 or fewer, oldest first. An event is deleted only after the server answers applied, duplicate, ignored or rejected. On 5xx or network failure the client backs off. On 401 it waits for sign-in. Online lesson completion uses the same path, so there is one code path.
- **Server:** auth (`requireUser`), per-user rate limit, then zod (at most 100 events and 64 KB). Each event runs in one transaction:
  1. Insert a `ProgressEventReceipt`. Receipts belong to the caller. If the id exists for the same user, return the stored outcome. If it exists for another user, answer `rejected`.
  2. Reject a wrong learner, a wrong type, a lesson outside the course, or a learner who is not enrolled.
  3. Answer `ignored` for an archived lesson.
  4. Otherwise apply.
- **Conflict rules:**
  - **Time clamp:** `occurredAt` is clamped to [enrolledAt, receivedAt].
  - **Completion:** completion is a union and never reverts. The earliest clamped time wins.
  - **Resume point:** the latest clamped `positionAt` wins.
  - **Practice results:** each one is a new `PracticeResult` row.
  
  `LessonProgress.source` records ONLINE or OFFLINE_SYNC. Receipts older than 90 days are purged for **all** users by a bounded delete (`DELETE … WHERE ctid IN (SELECT ctid … WHERE received_at < now() - interval '90 days' LIMIT 1000)`) that runs after each sync request, so no scheduler is needed (ADR-0022). A replay after the purge answers `duplicate`, not an error. Lesson events are idempotent under the union rule, and `practice_result.client_event_id` is unique, so the replayed event changes nothing.
- **Sync never** scores a graded quiz, completes a stage or an enrolment, or issues a certificate or a skill (ADR-0042). Synced completions count towards unlocking an assessment, the same as online ones (D23). If, under the learner lock, every module in the enrolled courses for a stage is now complete and no `stage_unlock` row exists, sync inserts that row once. It never deletes or updates an existing unlock, pass, stage completion or certificate, even when later content adds, archives or versions a lesson (ADR-0042).
- **What is cached:**
  - Precache: the `/learn` shell only, under the precache budget.
  - Cache API `lesson-<slug>-v<version>`: the bundle and media. The bundle holds sanitised HTML rendered on the server (ADR-0040), so the client needs no Markdown parser. Lessons marked non-downloadable are left out. These are fetched with CORS on an explicit Download, stored only as full 200 responses, and served for range requests.
  - IndexedDB stores, one per purpose and keyed by learner: `learner` (snapshot), `downloads`, `outbox`, `analytics`.
  - Nothing in localStorage. Assessment, sync, certificate and verify routes are network-only.
- **Quota:** call `persist()` on the first download and `estimate()` before each one. Refuse a download that would pass 80% of the quota, and cap downloads at 2 GB by default. On `QuotaExceededError`, delete the half-written lesson and tell the learner.
- **Updates:**
  - Shell updates wait for the learner ("Update ready").
  - `GET /api/learn/versions` drives "Update available". Changed lessons are fetched by `contentHash`, and the old cache is swapped out atomically.
  - A `bundleFormat` mismatch asks for an app update.
  - Removed lessons are answered `ignored`.
- **Shared devices** (spec §19.7):
  - Sign-out first tries to flush the outbox.
  - If unsynced events remain, the learner is told they will be lost and must confirm before the wipe.
  - Then that learner's stores and downloads are deleted. A "shared device" choice turns off downloads.
- **Offline analytics (OFL-03d)** moves to R3 with journey O11 (CTO ruling; the Delivery Lead agreed). It will go through the existing analytics wrapper, with no new PostHog coupling.

### Consequences

- Good: the server contract is small and testable. Replays are harmless. Assessments stay the only gate.
- Bad: one more table with a purge job (receipts). Clamping can move an offline completion later than when it really happened. That is accepted, because only order matters for unlocking.
- Bad: if the browser evicts the origin under storage pressure, unsynced events are lost. Frequent flushes and install guidance reduce this.

### Confirmation

- API tests:
  - a replayed batch changes nothing;
  - a replay after the purge answers `duplicate`;
  - another user's receipt id is rejected;
  - a wrong learner is rejected;
  - an assessment, stage or certificate type is rejected;
  - clamping works;
  - an archived lesson is answered `ignored`;
  - no sync or bundle response contains a graded question or key.
- A unit test proves the worker's route table sends assessment, sync, certificate and verify routes to the network only.
- TST-09 (O1–O4, O12) runs in CI against a production build with the worker.
- ADR-0011's status line becomes "Accepted; superseded in part by ADR-0041" in the same PR.

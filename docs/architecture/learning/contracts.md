<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# R1 learning contracts: API and module

- Status: Proposed. Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Relates to: ADR-0040 to ADR-0043, ADR-0028 (data access), ADR-0009 (module boundary), route inventory (`docs/architecture/route-inventory.json`, plan PR 21), AGENTS.md (plan PR 16)

## 1. Conventions every route follows

- **Thin routes.** Pages Router API routes under `src/pages/api/learn/**`, `src/pages/api/hubs/**` and `src/pages/api/admin/learn/**` (ADR-0014). Each one does five things in order:
  1. auth wrapper;
  2. rate limit;
  3. zod parse of body, query and params;
  4. one call to a `@/sldtp/learning` (or `hubs`) index function;
  5. map the result to HTTP.
  
  No Prisma import in routes. Module functions call `src/lib/server/data/learning*.ts` (ADR-0028), and each query is scoped to the caller.
- **Feature flag.** Every learning page and route returns 404 when `FEATURE_LEARN` is off (`src/lib/flags.ts`, off in production until R1 ships).
- **Auth classes** (route inventory `auth`):
  - `public`;
  - `authenticated` (`requireUser`);
  - `role-gated` (`requireHubStaff(hubId)`, `requireAdmin`). Admins and hub staff need step-up per ADR-0006.
  
  Agent surface in R1 (CTO ruling): no MCP server and no write or authenticated learning tools. Agent API keys are refused on every authenticated and role-gated learning route (fail closed). On the two public catalogue reads (`/api/learn/catalogue`, `/api/learn/courses/[slug]`) an agent key is **not** refused: the caller is treated as anonymous. Both routes are listed in the route inventory as `public`.
- **Input class:** every new route is `validated` or `no-input`. No new `legacy` entries.
- **Hub scope** is enforced in `src/lib/server/data`, not only in routes. Every staff data function takes the auth context. It checks that the learner is a `CohortMember` of a hub the caller staffs, or that the caller is an admin, and returns `NOT_FOUND` otherwise. Each function has a refusal test.
- **Audited writes** run inside `withActor(ctx, tx)`, which sets `SET LOCAL app.actor_id`. The database triggers write the audit rows (schema-proposal §7).
- **Errors:** `{ error: { code, message } }`. Codes:
  - `VALIDATION_FAILED` (400);
  - `UNAUTHENTICATED` (401);
  - `FORBIDDEN` (403);
  - `NOT_FOUND` (404; also used for "not yours", ADR-0028);
  - `NOT_ENROLLED`, `NOT_ELIGIBLE`, `NO_ATTEMPTS_LEFT`, `SESSION_MISMATCH` (409);
  - `ATTEMPT_EXPIRED` (410);
  - `PAYLOAD_TOO_LARGE` (413);
  - `RATE_LIMITED` (429, with `Retry-After`);
  - `UPGRADE_REQUIRED` (426, bundle format too new for the shell).
- **Cache classes** (ADR-0024, [ADR-0045](../../adr/0045-api-cache-private-no-store.md)):
  - `personal`: `private, no-store`. This is the default for every `/api/*` response.
  - `public-short`: `public, s-maxage=300, stale-while-revalidate=60`. An API route may use this only when its prefix is on `PUBLIC_API_CACHE_PREFIXES`.
  - `live`: `no-store` on a public page.
  - `immutable`: versioned media URLs from the media host.
- **Worker routing** (ADR-0041):
  - `cache-on-download`: Cache API on an explicit Download.
  - `network-only`: always the network.
- **Rate limits** use the existing shared limiter (Upstash is already the shared store, so there is no separate prerequisite slice). Limits are per user unless marked IP. The figures are starting values, set in one config file.

## 2. Learner endpoints (J14, J15, J16)

| Route | Method | Auth | Input (zod shape) | Response | Errors | Rate limit | Cache / worker |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/api/learn/catalogue` | GET | public | query `{ stage?, locale? }` | `{ stages: [{ stage, courses: [{ slug, title, summary, track?, level, lessonCount, minutes }] }] }` | — | 60/min IP | public-short |
| `/api/learn/courses/[slug]` | GET | public | params `{ slug }` | course detail, sections and lesson titles (no bodies) | `NOT_FOUND` | 60/min IP | public-short |
| `/api/learn/me` | GET | authenticated | none | learner snapshot: `{ learnerId, displayName, programme: { startStage?, track?, stages: [{ stage, completedVia?, unlockedAt? }] }, enrolments: [{ courseSlug, version, completedAt?, lessons: [{ slug, section, completedAt?, positionSec? }] }], assessments: [{ quizId, kind, stage?, eligible, attemptsLeft, openAttemptId? }], certificate?: { serial, issuedAt, revoked } }`. Building the snapshot may insert a `stage_unlock` row under the learner lock, never delete one | — | 60/min | personal; the client writes it to IndexedDB `learner` |
| `/api/learn/enrolments` | POST | authenticated | `{ courseSlug: slug }` | `201 { courseSlug, enrolledAt }` (`200` if already enrolled) | `NOT_FOUND` | 20/min | personal, network-only |
| `/api/learn/lessons/[course]/[lesson]` | GET | authenticated + enrolled | params | `{ slug, title, section, kind, html, media?: { url, captions[] }, contentHash }` | `NOT_FOUND`, `NOT_ENROLLED` | 120/min | personal; cached text-only when opened online |
| `/api/learn/versions` | GET | authenticated | query `{ courses: slug[] ≤ 50 }` | `{ bundleFormat, courses: [{ slug, version, lessons: [{ slug, contentHash, bytes: { audio, p240, p360 } }], practice: [{ quizId, contentHash }] }], packOrigins?: [] }` | — | 30/min | personal, network-only |
| `/api/learn/bundle/[slug]` | GET | authenticated + enrolled | params, query `{ quality: 'audio' \| 'p240' \| 'p360' }` | bundle v1: `{ bundleFormat, slug, version, lessons: [{ slug, section, title, kind, html, contentHash, media?: { url, bytes }, captions[] }], practice: [{ quizId, contentHash, questions: [{ id, prompt, choices, correctChoiceId }] }] }`. `html` is sanitised on the server, so the client has no Markdown parser. Non-downloadable lessons are left out. No PLACEMENT or STAGE content | `NOT_FOUND`, `NOT_ENROLLED`, `UPGRADE_REQUIRED` | 20/min | personal; cache-on-download |
| `/api/learn/sync` | POST | authenticated | `{ events: Event[1..100] }`, at most 64 KB. `Event` is a discriminated union on `type` (ADR-0041) | `{ results: [{ clientEventId, outcome: 'applied' \| 'duplicate' \| 'ignored' \| 'rejected', reason? }] }`. Receipts belong to the caller. A replay after the 90-day purge answers `duplicate` | `VALIDATION_FAILED`, `PAYLOAD_TOO_LARGE` | 30/min | personal, network-only |
| `/api/learn/assessments/[quizId]/start` | POST | authenticated, live session | params `{ quizId: cuid }`, body `{}` | `{ attemptId, attemptNo, expiresAt, serverNow, questions: [{ id, prompt, choices }], answers }`, in the attempt's served order (shuffled per attempt). A live attempt is returned only to the session that started it. A concurrent Start that hits `23505` re-reads and returns the live attempt. A stage Start is eligible only with a `stage_unlock` row (inserted here if the module rule is now true) | `NOT_FOUND`, `NOT_ELIGIBLE` (including placement after any STAGE attempt or stage completion, or a stage test with no unlock), `NO_ATTEMPTS_LEFT`, `SESSION_MISMATCH` | 10/min | personal, network-only |
| `/api/learn/assessments/attempts/[id]` | GET | authenticated, owner | params | `{ status, expiresAt, serverNow, score?, passed?, remediation?: [{ courseSlug, lessonSlug, title }] }`. A read past `expires_at` plus the 120 s grace (not at expiry itself) finalises the attempt to EXPIRED_SCORED from its saved answers | `NOT_FOUND` | 60/min | personal, network-only |
| `/api/learn/assessments/attempts/[id]/answers` | PUT | authenticated, owner, same session | `{ answers: Record<questionId, choiceId> }`, at most 200 entries | `{ savedAt }` (compare-and-set on STARTED and not past `expires_at`) | `NOT_FOUND`, `SESSION_MISMATCH`, `ATTEMPT_EXPIRED` | 120/min | personal, network-only. Autosave while online; never stored in IndexedDB |
| `/api/learn/assessments/attempts/[id]/submit` | POST | authenticated, owner, same session | `{ answers: Record<questionId, choiceId> }`, at most 200 entries | `{ score, passed, stageCompleted?, certificateSerial?, remediation? }` (one compare-and-set; a retry or double submit returns the stored result) | `NOT_FOUND`, `SESSION_MISMATCH`, `ATTEMPT_EXPIRED` | 10/min | personal, network-only |
| `/api/learn/self-assessment` | POST | authenticated | `{ phase: 'PRE' \| 'POST', instrumentVersion: int, answers: Record<string, int> }` | `201 { level }` | `VALIDATION_FAILED`, `NOT_ELIGIBLE` (POST before programme end) | 5/min | personal, network-only |
| `/api/learn/portfolio` | POST | authenticated, live session | `{ items: [{ title ≤ 120, url: https URL }] 1..10 }` | `201 { submissionId, attemptNo, status }`. A new row after a FAIL, no cap in R1 | `NOT_ELIGIBLE` (one already SUBMITTED, or already PASSED) | 5/min | personal, network-only |
| `/api/learn/certificate` | GET | authenticated | none | `{ serial, programme, issuedAt, revoked, verifyUrl } \| null` | — | 30/min | personal, network-only |
| `/learn/certificate` (page) | GET | authenticated, owner | none | Printable A4 HTML page: name, programme, date, serial and an inline SVG QR code to the verify URL. No PDF in R1 | `NOT_FOUND` | 10/min | personal, network-only |
| `/api/learn/programme/track` | PUT | authenticated, live session | `{ track: lower-case slug }` | `{ track, lockedAt? }` | `NOT_FOUND` (unknown track), `NOT_ELIGIBLE` (Stage 2 not complete, or track locked by a Stage 3 attempt) | 10/min | personal, network-only. Learner track choice; audited by trigger |
| `/verify/[serial]` (page, SSR) | GET | public | params `{ serial: /^[0-9A-Z-]{12,14}$/i }` | HTML: name, programme, issue date, Valid or "not valid" (revoked or erased; wording from configuration). Reachable whatever the learning flag | same "not found" page for unknown or malformed | 30/min IP | live (`no-store`, `noindex`); network-only |

`/learn/*` pages are static, client-rendered Pages Router pages with no data fetching at build time (spec §19.2). They read `/api/learn/*` when online and IndexedDB or the Cache API when offline. Assessment and portfolio pages show the "you need a connection" block offline (OFL-05b). Jobs, business, hub and admin pages show the connection page (OFL-05a).

## 3. Staff and admin endpoints

Hub routes live in the `hubs` module. They check `requireHubStaff(hubId)`, then call learning functions, which check hub scope again in the data layer. Admin routes cover non-cohort learners and content. Every row here is step-up, audited, `personal` cache class and network-only. There is no hub or admin route that records an assessment result in R1 (Delivery Lead; spec §19.6 paths are R3 candidates).

| Route | Method | Auth | Input | Response | Errors | Rate limit | Items |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/api/admin/learn/import` | POST | admin | `{ dryRun: boolean, package: CoursePackageV1 }`, at most 2 MB | `{ diff: { lessonsAdded, lessonsChanged, lessonsArchived, questionsChanged, versionAfter }, applied }` | `VALIDATION_FAILED` (with paths), `PAYLOAD_TOO_LARGE` | 10/h | COU-06, QUZ-05 |
| `/api/admin/learn/courses/[slug]/publish` | POST | admin | `{ published: boolean }` | `{ slug, version, published }` | `NOT_FOUND` | 30/h | COU-01 |
| `/api/hubs/[hubId]/enrolments` | POST | hub staff | `{ courseSlug, userIds: uuid[1..500] }` | `{ enrolled, alreadyEnrolled, notInHub: uuid[] }` | `NOT_FOUND`, `FORBIDDEN` | 20/h | CAT-03 |
| `/api/admin/learn/enrolments` | POST | admin | same as above, any learner | same | same | 20/h | CAT-03 |
| `/api/hubs/[hubId]/attempts/[attemptId]/void` | POST | hub staff | `{ reason: string 5..200 }` | `{ status: 'VOIDED' }` (compare-and-set on EXPIRED_SCORED) | `NOT_FOUND`, `NOT_ELIGIBLE` (not EXPIRED_SCORED) | 30/h | D23, OFL-05b |
| `/api/admin/learn/attempts/[attemptId]/void` | POST | admin | same | same | same | 30/h | D23 |
| `/api/hubs/[hubId]/learners/[userId]/programme` | PATCH | hub staff | `{ track?: lower-case slug, extraTimePercent?: 0..50 }` (refused once the track is locked) | updated programme row | `NOT_FOUND` | 60/h | STG-01, GAP-08 |
| `/api/admin/learn/learners/[userId]/programme` | PATCH | admin | same | same | same | 60/h | STG-01, GAP-08 |
| `/api/hubs/[hubId]/portfolio/[submissionId]/mark` | POST | hub staff | `{ result: 'PASS' \| 'FAIL' }` | `{ status, stageCompleted?, certificateSerial? }` | `NOT_FOUND`, `NOT_ELIGIBLE` | 60/h | STG-04 stub, CRT-01 |
| `/api/admin/learn/portfolio/[submissionId]/mark` | POST | admin | same | same | same | 60/h | STG-04 stub |
| `/api/admin/learn/certificates/[serial]/revoke` | POST | admin | `{ reason: string 5..200 }` | `{ revokedAt }` (compare-and-set on not revoked; a repeat returns the stored row) | `NOT_FOUND` | 30/h | CRT-04 |
| `/api/admin/learn/certificates/[serial]/reissue` | POST | admin | `{}` | `{ reissuedAt }` (compare-and-set on revoked) | `NOT_FOUND`, `NOT_ELIGIBLE` (not revoked) | 30/h | CRT-04 |
| `/api/hubs/[hubId]/exports/scores.csv` | GET | hub staff | query `{ courseSlug? , stage? }` | CSV of the hub's cohort: learner id, display name, stage, attempts, best score, passed, certificate | — | 10/h | PRG-02, HUB-03 |
| `/api/admin/learn/exports/scores.csv` | GET | admin | query `{ courseSlug?, stage?, cohort?: 'cohort' \| 'non-cohort' \| 'all' }` | same, national | — | 10/h | PRG-02 |

REP-01 training exports (with inclusion breakdowns) are routes in `admin/reporting`. They read learning facts through `learning.reportingFacts()` and inclusion data through the `InclusionReport` view. No learning route returns demographic data.

## 4. Module contract: `src/sldtp/learning/index.ts`

The public API is plain functions. Each takes an auth context first, and the caller's identity comes only from that context. Types come from zod schemas in `learning/schemas.ts`. Internals (`data/`, `scoring.ts`, `sync.ts`, `bundle.ts`, `import.ts`) are not exported.

```ts
// Context built by the auth facade; never from request bodies.
export type LearnerCtx = { userId: string; sessionId: string };
export type StaffCtx = { userId: string; sessionId: string; scope: { kind: 'hub'; hubId: string } | { kind: 'admin' } }; // hub scope checked against CohortMember in src/lib/server/data
export type ViewerCtx = { kind: 'self'; userId: string } | { kind: 'business'; userId: string; businessId: string } | { kind: 'admin'; userId: string };

// Catalogue and content (COU-01..04, ADR-0040)
export function listCatalogue(q: CatalogueQuery): Promise<Catalogue>;
export function getCourse(slug: string): Promise<CourseDetail | null>;
export function getLesson(ctx: LearnerCtx, course: string, lesson: string): Promise<LessonView | NotFound>;
export function importCoursePackage(ctx: StaffCtx, pkg: CoursePackageV1, opts: { dryRun: boolean }): Promise<ImportDiff>;
export function setCoursePublished(ctx: StaffCtx, slug: string, published: boolean): Promise<CourseRef>;

// Enrolment and progress (COU-02, COU-05, CAT-03, ADR-0041)
export function enrol(ctx: LearnerCtx, courseSlug: string): Promise<EnrolmentView>;
export function enrolCohort(ctx: StaffCtx, courseSlug: string, userIds: readonly string[]): Promise<CohortEnrolResult>;
export function getLearnerSnapshot(ctx: LearnerCtx): Promise<LearnerSnapshot>;
export function getVersions(ctx: LearnerCtx, slugs: readonly string[]): Promise<VersionsView>;
export function getBundle(ctx: LearnerCtx, slug: string, quality: Quality): Promise<BundleV1 | NotFound>;
export function applySyncBatch(ctx: LearnerCtx, batch: SyncBatch): Promise<SyncResults>;
// After each batch, a bounded delete purges receipts older than 90 days for all users; no scheduler (ADR-0022).

// Assessments (QUZ, STG, GAP-08, ADR-0042)
export function startAttempt(ctx: LearnerCtx, quizId: string): Promise<StartedAttempt | AssessmentRefusal>;
export function saveAnswers(ctx: LearnerCtx, attemptId: string, answers: Answers): Promise<{ savedAt: Date } | AssessmentRefusal>;
export function submitAttempt(ctx: LearnerCtx, attemptId: string, answers: Answers): Promise<AttemptResult | AssessmentRefusal>;
export function getAttempt(ctx: LearnerCtx, attemptId: string): Promise<AttemptView | NotFound>;
export function voidAttempt(ctx: StaffCtx, attemptId: string, reason: string): Promise<VoidResult>;
export function chooseTrack(ctx: LearnerCtx, track: string): Promise<ProgrammeView | AssessmentRefusal>;
export function updateProgramme(ctx: StaffCtx, userId: string, patch: ProgrammePatch): Promise<ProgrammeView>;
export function submitSelfAssessment(ctx: LearnerCtx, input: SelfAssessmentInput): Promise<{ level: number }>;
export function submitPortfolio(ctx: LearnerCtx, input: PortfolioInput): Promise<PortfolioView>;
export function markPortfolio(ctx: StaffCtx, submissionId: string, result: 'PASS' | 'FAIL'): Promise<MarkResult>;

// Certificates (CRT, ADR-0043)
export function getOwnCertificate(ctx: LearnerCtx): Promise<CertificateView | null>;
export function getPrintableCertificate(ctx: LearnerCtx): Promise<PrintableCertificate | NotFound>; // data for the A4 page; QR as SVG
export function verifyCertificate(serial: string): Promise<PublicVerification | NotFound>; // public fields only
export function revokeCertificate(ctx: StaffCtx, serial: string, reason: string): Promise<CertificateView>;
export function reissueCertificate(ctx: StaffCtx, serial: string): Promise<CertificateView>;

// Read models for other modules (ACC-04, S2J-03, OPP-06, PRG-02, REP-01)
export function getLearningRecord(ctx: ViewerCtx, userId: string): Promise<LearningRecord | NotFound>; // business: only with a real application from that learner, checked in the data layer // courses completed, stages, certificate + verify link
export function scoresForExport(ctx: StaffCtx, q: ScoresQuery): AsyncIterable<ScoreRow>;
export function reportingFacts(q: ReportingQuery): AsyncIterable<LearningFact>; // ids and outcomes only; no names or demographics

// Shared schemas for routes
export { catalogueQuery, syncBatch, startParams, submitBody, coursePackageV1, cohortEnrolBody, voidBody, programmePatch, portfolioBody, selfAssessmentBody } from './schemas';
```

**Allowed imports:**

- `learning` imports `@/sldtp/skills` (to write `UserSkill`), `@/sldtp/platform` (audit, media URLs, rate limit, env) and `src/lib/server/data`, `src/lib/server/log`.
- `hubs` and `admin` import `learning`. `learning` never imports `hubs`. Hub scope is checked by `src/lib/server/data`, which joins `CohortMember` and `HubStaff` directly, so no learner-id list is passed in from routes.
- OPP-06 matching and the S2J-03 applicant view (Earn code in `src/features`) call `getLearningRecord` and `skills.getVerifiedSkills` through the index.

## 5. Agent-facing surfaces

The build plan, spec and Exit Bar call for no MCP server or agent tool surface for learning in R1. Agent API keys stay limited to the Earn agent routes (spec §2, §10). Every authenticated and role-gated learning route refuses them, so an agent cannot enrol, sync, take an assessment or receive a certificate. That protects assessment integrity. The two public catalogue reads do not refuse an agent key; they treat the caller as anonymous (CTO ruling), and the route inventory lists both.

The "agent contract" for R1 is therefore the coding-agent one:

- the `index.ts` API above;
- `src/sldtp/learning/README.md` (purpose, public API, allowed imports, journeys J14–J16, tests);
- the AGENTS.md five rules.

A read-only catalogue tool for agents is left out (YAGNI). It can be added later on top of `listCatalogue` without schema change.

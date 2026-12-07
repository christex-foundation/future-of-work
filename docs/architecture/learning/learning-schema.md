<!-- SPDX-License-Identifier: AGPL-3.0-only -->

R1 learning Prisma fragment (design only, not applied). Append the models below to `prisma/schema.prisma` in slices L1 and L2, and add the commented back-relations to the existing `User` model.

```prisma
// R1 learning schema proposal (design only, not applied).
// Fragment to append to prisma/schema.prisma in the R1 learning schema slices
// (slices.md L1 and L2). Conventions follow ADR-0032: cuid ids, real foreign keys
// with an explicit onDelete, an index on every foreign-key column, snake_case via
// @map / @@map, slugs stored lower-cased with a CHECK in the migration SQL.
// Decisions: ADR-0040 (content), ADR-0041 (progress and sync),
// ADR-0042 (assessments), ADR-0043 (certificates).
//
// Ownership (ADR-0009 module map): every model here is `learning` except
// Skill and UserSkill (`skills`). Hub, HubStaff, CohortMember (`hubs`) and
// AuditLog (`platform`) are prerequisites owned elsewhere; no learning model
// has a foreign key to them.
//
// Hand-written SQL in the migrations (Prisma 7 does not emit these, and `migrate diff`
// ignores them, so L2's database tests assert each one exists):
//   - lower-case CHECKs on course.slug, lesson.slug, quiz.slug, course.track, quiz.track,
//     learner_programme.track;
//   - CHECK (char_length(btrim(lesson.section)) > 0);
//   - CHECK quiz.time_limit_sec BETWEEN 60 AND 14400; CHECK extra_time_percent BETWEEN 0 AND 50;
//   - per-kind CHECKs on quiz; partial uniques noted on each model;
//   - AFTER UPDATE audit triggers (function owned by P1 / AUT-08, see schema-proposal §7) on:
//     certificate (revoked_at, reissued_at, holder_name), quiz_attempt (status -> VOIDED),
//     learner_programme (extra_time_percent, track), portfolio_submission (status),
//     course (published, version, archived_at).

// ---------- Enums ----------

enum Stage {
  FOUNDATIONS
  PRODUCTIVITY_EMPLOYABILITY
  SPECIALISATION_JOB_LINKAGE
}

enum SkillLevel {
  BASIC
  INTERMEDIATE
  ADVANCED
}

enum LessonKind {
  TEXT
  VIDEO
  PDF
}

/// COURSE (course-end graded quiz) is left out until a course needs one (open-questions Q6).
enum QuizKind {
  PLACEMENT
  STAGE
  PRACTICE
}

/// EXPIRED_SCORED: finalised on read after expires_at, scored from the autosaved answers; counts unless voided.
enum AttemptStatus {
  STARTED
  SUBMITTED
  EXPIRED_SCORED
  VOIDED
}

enum EnrolmentSource {
  SELF
  HUB_STAFF
  ADMIN
}

enum ProgressSource {
  ONLINE
  OFFLINE_SYNC
}

enum StageCompletionVia {
  PASSED
  PLACED
}

enum SelfAssessmentPhase {
  PRE
  POST
}

enum PortfolioStatus {
  SUBMITTED
  PASSED
  FAILED
}

enum SkillSource {
  SELF
  COURSE
  HUB_ENDORSED
}

// ---------- Content (ADR-0040) ----------

model Course {
  id          String     @id @default(cuid())
  slug        String     @unique // lower-cased; stable key from the content package
  version     Int        @default(1) // bumped in the publish transaction whenever any lesson or practice quiz changes
  title       String
  summary     String     @db.Text
  stage       Stage
  track       String? // Stage 3 track slug, lower-case (CHECK); null for Stages 1 and 2 (STG-01)
  level       SkillLevel
  locale      String     @default("en")
  published   Boolean    @default(false)
  publishedAt DateTime?  @map("published_at")
  archivedAt  DateTime?  @map("archived_at") // soft delete; never hard-deleted once anyone enrolled
  createdAt   DateTime   @default(now()) @map("created_at")
  updatedAt   DateTime   @updatedAt @map("updated_at")

  lessons    Lesson[]
  quizzes    Quiz[]
  skills     CourseSkill[]
  enrolments Enrolment[]
  userSkills UserSkill[]

  @@index([stage, published])
  @@map("course")
}

model Lesson {
  id           String     @id @default(cuid())
  courseId     String     @map("course_id")
  slug         String // lower-cased; stable across imports, unique within the course
  position     Int
  section      String // required module label (lesson.section); no Module table (spec v0.13). CHECK non-empty after trim; import rejects a missing or empty section
  title        String
  kind         LessonKind
  bodyMd       String?    @map("body_md") @db.Text // Markdown only; no raw HTML, no MDX
  mediaKey     String?    @map("media_key") // provider-neutral object key; URL built by platform media helper
  renditions   Json? // { audio?: {key, bytes}, p240?: {key, bytes}, p360?: {key, bytes} } (OFL-02a)
  captions     Json? // [{ locale, key }]
  durationSec  Int?       @map("duration_sec")
  downloadable Boolean    @default(true) // false for content licensed online-only (spec §19.9)
  contentHash  String     @map("content_hash") // sha256 of body, media keys and renditions; drives per-lesson re-download
  archivedAt   DateTime?  @map("archived_at") // removed from the course; sync answers "ignored"
  updatedAt    DateTime   @updatedAt @map("updated_at")

  course     Course           @relation(fields: [courseId], references: [id], onDelete: Restrict)
  progress   LessonProgress[]
  remediates Question[]       @relation("Remediation")

  @@unique([courseId, slug])
  @@index([courseId, position])
  @@map("lesson")
}

model CourseSkill {
  courseId String @map("course_id")
  skillId  String @map("skill_id")

  course Course @relation(fields: [courseId], references: [id], onDelete: Cascade)
  skill  Skill  @relation(fields: [skillId], references: [id], onDelete: Restrict)

  @@id([courseId, skillId])
  @@index([skillId])
  @@map("course_skill")
}

// ---------- Assessment (ADR-0042) ----------

model Quiz {
  id            String    @id @default(cuid())
  slug          String    @unique // lower-cased; stable key from the content package
  kind          QuizKind
  courseId      String?   @map("course_id") // PRACTICE only
  stage         Stage? // STAGE only
  track         String? // lower-case track slug (CHECK); STAGE with stage = SPECIALISATION_JOB_LINKAGE only
  title         String
  passMark      Int?      @map("pass_mark") // percent; STAGE only (default 60 in the package)
  maxAttempts   Int       @default(1) @map("max_attempts") // STAGE 2 (one re-attempt), PLACEMENT 1, PRACTICE ignored
  timeLimitSec  Int?      @map("time_limit_sec") // required for PLACEMENT and STAGE (GAP-08); CHECK 60..14400 s; no default
  placementCuts Json?     @map("placement_cuts") // PLACEMENT only: [{ minScore, startStage }]
  version       Int       @default(1)
  contentHash   String?   @map("content_hash") // PRACTICE only: sha256 of questions and keys; listed by /versions so practice changes are fetched
  published     Boolean   @default(false)
  archivedAt    DateTime? @map("archived_at")
  createdAt     DateTime  @default(now()) @map("created_at")
  updatedAt     DateTime  @updatedAt @map("updated_at")

  course    Course?          @relation(fields: [courseId], references: [id], onDelete: Restrict)
  questions Question[]
  attempts  QuizAttempt[]
  practice  PracticeResult[]

  // CHECK constraints in migration SQL (Prisma cannot express them):
  //   kind = 'PRACTICE'  -> course_id IS NOT NULL AND stage IS NULL
  //   kind = 'STAGE'     -> stage IS NOT NULL AND course_id IS NULL AND pass_mark IS NOT NULL AND time_limit_sec IS NOT NULL
  //   kind = 'PLACEMENT' -> course_id IS NULL AND stage IS NULL AND placement_cuts IS NOT NULL AND time_limit_sec IS NOT NULL
  // Partial unique: one published STAGE quiz per (stage, coalesce(track, '')) WHERE published AND archived_at IS NULL.
  @@index([courseId])
  @@index([kind, stage])
  @@map("quiz")
}

model Question {
  id                  String    @id @default(cuid())
  quizId              String    @map("quiz_id")
  key                 String // stable key from the content package, unique within the quiz
  position            Int
  prompt              String    @db.Text
  choices             Json // [{ id, label }]; single choice only (D4); true/false is two choices
  correctChoiceId     String    @map("correct_choice_id") // never selected for clients except PRACTICE bundles
  remediationLessonId String?   @map("remediation_lesson_id") // targeted remediation after a failed STAGE attempt (STG-03)
  archivedAt          DateTime? @map("archived_at") // edits archive the old row and insert a new one

  quiz              Quiz    @relation(fields: [quizId], references: [id], onDelete: Restrict)
  remediationLesson Lesson? @relation("Remediation", fields: [remediationLessonId], references: [id], onDelete: SetNull)

  // Partial unique in migration SQL: (quiz_id, key) WHERE archived_at IS NULL.
  @@index([quizId, key])
  @@index([quizId, position])
  @@index([remediationLessonId])
  @@map("question")
}

model QuizAttempt {
  id             String        @id @default(cuid())
  userId         String        @map("user_id")
  quizId         String        @map("quiz_id")
  attemptNo      Int           @map("attempt_no") // 1-based; serialises concurrent starts
  status         AttemptStatus @default(STARTED)
  servedOrder    Json          @map("served_order") // [{ questionId, choiceIds[] }] in the shuffled order served; scoring and review use it
  answers        Json? // { [questionId]: choiceId }; autosaved while STARTED (compare-and-set), frozen at submit or expiry
  answersSavedAt DateTime?     @map("answers_saved_at")
  score          Int? // percent, server-computed
  passed         Boolean?
  startedAt      DateTime      @default(now()) @map("started_at") // server time
  expiresAt      DateTime      @map("expires_at") // server time; includes the learner's extra-time allowance
  submittedAt    DateTime?     @map("submitted_at")
  sessionHash    String        @map("session_hash") // sha256 of the auth session id that started it
  voidedAt       DateTime?     @map("voided_at")
  voidedById     String?       @map("voided_by_id")
  voidReason     String?       @map("void_reason")

  user     User             @relation("AttemptTaker", fields: [userId], references: [id], onDelete: Restrict)
  quiz     Quiz             @relation(fields: [quizId], references: [id], onDelete: Restrict)
  voidedBy User?            @relation("AttemptVoider", fields: [voidedById], references: [id], onDelete: Restrict)
  stage    StageCompletion?

  // Partial unique in migration SQL: one STARTED attempt per (user_id, quiz_id) WHERE status = 'STARTED'.
  // All status changes are one compare-and-set UPDATE ... WHERE status = 'STARTED' ... RETURNING (ADR-0042).
  @@unique([userId, quizId, attemptNo])
  @@index([quizId, status])
  @@index([voidedById])
  @@map("quiz_attempt")
}

// ---------- Enrolment, progress and sync (ADR-0041) ----------

model Enrolment {
  userId       String          @map("user_id")
  courseId     String          @map("course_id")
  source       EnrolmentSource @default(SELF)
  enrolledById String?         @map("enrolled_by_id") // hub staff or admin for CAT-03
  enrolledAt   DateTime        @default(now()) @map("enrolled_at")
  completedAt  DateTime?       @map("completed_at") // set only in the stage-completion transaction (ADR-0042)

  user       User   @relation("Enrolled", fields: [userId], references: [id], onDelete: Restrict)
  course     Course @relation(fields: [courseId], references: [id], onDelete: Restrict)
  enrolledBy User?  @relation("Enroller", fields: [enrolledById], references: [id], onDelete: SetNull)

  @@id([userId, courseId])
  @@index([courseId, completedAt])
  @@index([enrolledById])
  @@map("enrolment")
}

model LessonProgress {
  userId      String          @map("user_id")
  lessonId    String          @map("lesson_id")
  completedAt DateTime?       @map("completed_at") // earliest clamped time wins; never goes back to null
  source      ProgressSource? // path that set completedAt
  positionSec Int?            @map("position_sec") // resume point
  positionAt  DateTime?       @map("position_at") // latest clamped time wins
  updatedAt   DateTime        @updatedAt @map("updated_at")

  user   User   @relation("Progress", fields: [userId], references: [id], onDelete: Restrict)
  lesson Lesson @relation(fields: [lessonId], references: [id], onDelete: Restrict)

  @@id([userId, lessonId])
  @@index([lessonId])
  @@map("lesson_progress")
}

model ProgressEventReceipt {
  clientEventId String   @id @map("client_event_id") @db.Uuid // UUIDv7 made on the device
  userId        String   @map("user_id")
  type          String // lesson.completed | lesson.position | practice.result
  outcome       String // applied | ignored | rejected
  receivedAt    DateTime @default(now()) @map("received_at")

  user User @relation("Receipts", fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([receivedAt]) // 90-day purge
  @@map("progress_event_receipt")
}

model PracticeResult {
  id            String   @id @default(cuid())
  clientEventId String   @unique @map("client_event_id") @db.Uuid
  userId        String   @map("user_id")
  quizId        String   @map("quiz_id")
  score         Int // percent as marked on the device; never read by completion, stage or certificate logic
  answers       Json
  occurredAt    DateTime @map("occurred_at") // clamped
  receivedAt    DateTime @default(now()) @map("received_at")

  user User @relation("Practice", fields: [userId], references: [id], onDelete: Cascade)
  quiz Quiz @relation(fields: [quizId], references: [id], onDelete: Restrict)

  @@index([userId, quizId])
  @@index([quizId])
  @@map("practice_result")
}

// ---------- Programme state (ADR-0042) ----------

/// Created on first enrolment or placement. Every programme-changing transaction starts with
/// SELECT ... FROM learner_programme WHERE user_id = $1 FOR UPDATE (ADR-0042).
model LearnerProgramme {
  userId           String    @id @map("user_id")
  track            String? // lower-case track slug (CHECK); learner or hub staff choose
  trackLockedAt    DateTime? @map("track_locked_at") // set at the first Stage 3 attempt; track is fixed after
  startStage       Stage?    @map("start_stage") // from placement
  placedAt         DateTime? @map("placed_at")
  extraTimePercent Int       @default(0) @map("extra_time_percent") // column default 0; CHECK 0..50; standard grant 25, maximum 50; audited by trigger; never from disability data
  completedAt      DateTime? @map("completed_at") // all three stages complete

  user User @relation("Programme", fields: [userId], references: [id], onDelete: Restrict)

  @@map("learner_programme")
}

// Written once when a stage summative first becomes unlocked (ADR-0042).
// A table, not a column: one row per learner and stage, same shape as stage_completion;
// the primary key enforces "written once"; a column on stage_completion would record
// the pass, not the unlock; three timestamps or a JSON field on learner_programme would
// be weaker and harder to query. Never updated or deleted (except the UAT-01 synthetic purge).
// Adding, archiving or versioning content must not remove this row, and must not undo a
// pass, a stage completion or a certificate.
model StageUnlock {
  userId     String   @map("user_id")
  stage      Stage
  unlockedAt DateTime @default(now()) @map("unlocked_at")

  user User @relation("StageUnlock", fields: [userId], references: [id], onDelete: Restrict)

  @@id([userId, stage])
  @@map("stage_unlock")
}

model StageCompletion {
  userId      String             @map("user_id")
  stage       Stage
  via         StageCompletionVia
  attemptId   String?            @unique @map("attempt_id") // the passing STAGE or PLACEMENT attempt
  completedAt DateTime           @default(now()) @map("completed_at")

  user    User         @relation("StageDone", fields: [userId], references: [id], onDelete: Restrict)
  attempt QuizAttempt? @relation(fields: [attemptId], references: [id], onDelete: Restrict)

  @@id([userId, stage])
  @@index([stage, completedAt])
  @@map("stage_completion")
}

model SelfAssessment {
  id                String              @id @default(cuid())
  userId            String              @map("user_id")
  phase             SelfAssessmentPhase
  instrumentVersion Int                 @map("instrument_version")
  answers           Json
  level             Int // DigComp 2.2 proficiency level, 1-8 (STG-05)
  submittedAt       DateTime            @default(now()) @map("submitted_at")

  user User @relation("SelfAssessed", fields: [userId], references: [id], onDelete: Restrict)

  @@unique([userId, phase])
  @@map("self_assessment")
}

/// STG-04 stub for R1: links only, one staff pass or fail. A new row after a FAIL is allowed, no cap in R1.
/// R4 adds rubric rows and moderation.
model PortfolioSubmission {
  id          String          @id @default(cuid())
  userId      String          @map("user_id")
  attemptNo   Int             @map("attempt_no")
  items       Json // [{ title, url }], https only, max 10
  status      PortfolioStatus @default(SUBMITTED)
  sessionHash String          @map("session_hash")
  submittedAt DateTime        @default(now()) @map("submitted_at")
  markedById  String?         @map("marked_by_id")
  markedAt    DateTime?       @map("marked_at")

  user     User  @relation("PortfolioOwner", fields: [userId], references: [id], onDelete: Restrict)
  markedBy User? @relation("PortfolioMarker", fields: [markedById], references: [id], onDelete: Restrict)

  @@unique([userId, attemptNo])
  @@index([status])
  @@index([markedById])
  @@map("portfolio_submission")
}

// ---------- Certificates (ADR-0043) ----------

model Certificate {
  id            String    @id @default(cuid())
  serial        String    @unique // public verification code: 12 Crockford base32 chars from 60 random bits
  userId        String    @map("user_id")
  programme     String // programme key, e.g. "sldtp-digital-skills"; leaves room for the ToT certificate
  holderName    String    @map("holder_name") // snapshot shown on the certificate page and verify page; replaced by a configurable placeholder on erasure
  issuedAt      DateTime  @default(now()) @map("issued_at")
  revokedAt     DateTime? @map("revoked_at")
  revokedReason String?   @map("revoked_reason")
  reissuedAt    DateTime? @map("reissued_at") // reissue clears revokedAt on this row (data-model-final §2.3)

  user User @relation("CertificateHolder", fields: [userId], references: [id], onDelete: Restrict)

  @@unique([userId, programme])
  @@map("certificate")
}

// ---------- Skills (owned by `skills`; included because SKL-01 writes them) ----------

model Skill {
  id         String    @id @default(cuid())
  slug       String    @unique
  name       String
  archivedAt DateTime? @map("archived_at") // archive, never delete

  users   UserSkill[]
  courses CourseSkill[]

  @@map("skill")
}

model UserSkill {
  userId     String      @map("user_id")
  skillId    String      @map("skill_id")
  source     SkillSource
  courseId   String?     @map("course_id") // set when source = COURSE
  verifiedAt DateTime?   @map("verified_at") // set when source = COURSE
  createdAt  DateTime    @default(now()) @map("created_at")

  user   User    @relation("SkillOwner", fields: [userId], references: [id], onDelete: Cascade)
  skill  Skill   @relation(fields: [skillId], references: [id], onDelete: Restrict)
  course Course? @relation(fields: [courseId], references: [id], onDelete: Restrict)

  // HUB_ENDORSED (endorsedById) is deferred until a hub endorsement item needs it.
  @@id([userId, skillId])
  @@index([skillId])
  @@index([courseId])
  @@map("user_skill")
}

// ---------- Back-relations to add to the existing Earn `User` model ----------
//   attempts          QuizAttempt[]         @relation("AttemptTaker")
//   attemptsVoided    QuizAttempt[]         @relation("AttemptVoider")
//   enrolments        Enrolment[]           @relation("Enrolled")
//   enrolmentsMade    Enrolment[]           @relation("Enroller")
//   lessonProgress    LessonProgress[]      @relation("Progress")
//   progressReceipts  ProgressEventReceipt[] @relation("Receipts")
//   practiceResults   PracticeResult[]      @relation("Practice")
//   programme         LearnerProgramme?     @relation("Programme")
//   stageCompletions  StageCompletion[]     @relation("StageDone")
//   stageUnlocks      StageUnlock[]         @relation("StageUnlock")
//   selfAssessments   SelfAssessment[]      @relation("SelfAssessed")
//   portfolios        PortfolioSubmission[] @relation("PortfolioOwner")
//   portfoliosMarked  PortfolioSubmission[] @relation("PortfolioMarker")
//   certificates      Certificate[]         @relation("CertificateHolder")
//   userSkills        UserSkill[]           @relation("SkillOwner")
```

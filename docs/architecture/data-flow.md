# Data flow

Checked against `develop` at `b6c208cf6`. **Planned** sections describe the beta. The field list is [data-model-final.md](../data-model-final.md).

## Current login

```mermaid
sequenceDiagram
  participant Browser
  participant Privy
  participant API as API route
  participant Token as getPrivyToken
  participant DB as Database
  Browser->>Privy: Email code
  Privy-->>Browser: Access token and privy-token cookie
  Browser->>API: Bearer token via src/lib/api.ts
  API->>Token: withAuth or getUserSession
  Token->>Token: verifyAuthToken
  Token-->>API: privyDid
  API->>DB: User lookup by privyDid
  API-->>Browser: 401, 403, or the handler result
```

`getPrivyToken` reads `Authorization` first and the `privy-token` cookie second, then calls `privy.utils().auth().verifyAuthToken`. The client is the module-level `PrivyClient` in `src/lib/privy.ts`. First login today is `POST /api/user/create`, which creates the `User` row from `privyDid`.

Uncaught browser errors and unhandled rejections go to public `POST /api/client-error`. The handler is unauthenticated. It checks origin, rate-limits, then caps the body at 4096 bytes using `Content-Length` and a counted stream. It returns 204 and writes one JSON log line. It does not write a database row. Server errors still go to Sentry when the EU DSN is set ([ADR-0027](../adr/0027-sentry-eu-server.md)).

`User.role` is a free string. The super-admin check is `role === 'GOD'`. Employer membership is `UserSponsors` plus `User.currentSponsorId`. The inherited `Account`, `Session` and `People` models are gone from this baseline.

## Current data

`prisma/schema.prisma` is the kept-Earn Postgres baseline ([ADR-0032](../adr/0032-baseline-schema-rules.md)). `relationMode = "foreignKeys"`. The migrations are `0000_baseline` and `0001_mail_capture_body` (optional `body` and `template` on `resend_logs`). Payment and learning tables arrive as additive migrations after this PR. Staging and previews apply those folders; production starts empty.

`User.privyDid` is required and unique. `Bounties` and `Submission` are the listing and application tables this product will not adapt ([ADR-0010](../adr/0010-build-jobs-module-fresh.md)).

## Current mail

`sendEmail` in `src/features/emails/utils/resend.ts` is the only outbound mail seam. Live send runs only when `APP_ENV` is `production`. Other values log the template name and return captured.

When `MAIL_CAPTURE=true` and `MAIL_CAPTURE_SECRET` is set, the captured body is written to `resend_logs`. Playwright reads it with `GET /api/email/captured?to=`, header `x-mail-capture-secret`. Production cannot enable this. [ADR-0046](../adr/0046-staging-mail-capture.md).

```mermaid
sequenceDiagram
  participant App as sendEmail
  participant DB as resend_logs
  participant QA as GET /api/email/captured
  App->>App: APP_ENV is not production
  App->>DB: status captured, body, subject, to
  QA->>QA: header matches MAIL_CAPTURE_SECRET
  QA->>DB: rows for that recipient
  QA-->>QA: body and hrefs
```

## Planned reads and writes

[ADR-0028](../adr/0028-data-access-layer.md) inserts `src/lib/server/data/` between the handler and the client. The handler builds an auth context from the Privy token, or it is on the public route list. The data function applies the owner or sponsor predicate and returns `null` when the row is missing or not owned. The handler maps `null` to 404. The login diagram above stays as it is until the wrappers stop querying `User` themselves.

## Planned login

[ADR-0006](../adr/0006-identity-with-privy-roles-in-sldtp.md). Email one-time code for every role. Google comes out of `loginMethods`. An admin who attempts a privileged action receives a Privy email-MFA code. Our API checks that code with `POST /v1/users/{user_id}/mfa/email/verification/verify`. The action proceeds when that call returns an MFA token. A missing or wrong code is blocked. A hub manager uses the same step-up. No authenticator-app TOTP and no SMS (amendment of 28 Nov 2026).

```mermaid
sequenceDiagram
  participant Browser
  participant Privy
  participant API as API route
  participant Session as getSessionUser
  participant DB as MySQL
  Browser->>Privy: Email address
  Privy-->>Browser: 6-digit code
  Browser->>Privy: Code
  Privy-->>Browser: Access token
  Browser->>API: Privileged action, bearer token
  API->>Session: requireRole
  Session->>Session: Verify with PRIVY_VERIFICATION_KEY
  Session->>DB: User by privyDid
  Session-->>API: User or 401 or 403
  alt Admin or hub manager, no recent step-up
    API-->>Browser: 403 step_up_required
    API->>Privy: POST mfa/email/verification/init
    Privy-->>Browser: Emailed code
    Browser->>API: POST /api/me/step-up with the code
    API->>Privy: POST mfa/email/verification/verify
    alt Code missing or wrong
      API-->>Browser: Blocked
    else MFA token returned
      API-->>Browser: Step-up cookie
      Browser->>API: Privileged action
      API-->>Browser: Action proceeds
    end
  end
```

The step-up cookie is `sldtp-step-up`. It is `HttpOnly` and `SameSite=Strict`, bound to `privyDid` and `sid`, for 8 hours, or 15 minutes for role changes and exports. The server cannot read the Privy session expiry, so the cookie is not capped at the access token expiration. `Secure` is set from `APP_ENV` (on for production, staging, and preview). Logout clears the cookie. The prompt calls `POST /api/me/step-up/init` when it opens. Hub CSV import pre-creates the Privy user by email, then the `User` row.

## Offline shell (OFL-00)

The production client registers `/sw.js` after load. Navigations try the network. When that fails, the worker serves the precached `/offline.html` ("You need a connection"). The worker does not cache API responses, Cache-Control private or no-store responses, or Set-Cookie. Lesson download and the `idb-keyval` outbox are later slices ([ADR-0011](../adr/0011-offline-learning-service-worker.md), [ADR-0041](../adr/0041-learning-progress-and-offline-sync.md)).

## Planned offline learning

[ADR-0011](../adr/0011-offline-learning-service-worker.md). Apply, employer, hub, and admin screens stay online.

```mermaid
sequenceDiagram
  participant Page as Learn page
  participant SW as Serwist worker
  participant Cache as Cache API
  participant Outbox as idb-keyval
  participant API as Learn API
  participant CDN as CDN
  Page->>API: Lesson bundle, questions without answers
  Page->>SW: Download lesson
  SW->>CDN: 360p video and captions
  SW->>Cache: Store lesson-slug-vN
  Page->>Outbox: Completion or quiz answers
  Page->>API: POST /api/learn/sync
  API->>API: Score, maxAttempts, certificate
  API-->>Page: Results
```

Progress keeps the earliest `completedAt`. Attempts past `maxAttempts` are stored as `overLimit`. If the Privy session expired offline, the outbox waits until the next sign-in.

Course completion is every lesson complete and the quiz passed. The learner signs in with the Privy email code.

## Planned domain model

19 tables, real foreign keys. Fields, delete rules, and the inclusion view are in [data-model-final.md](../data-model-final.md). The schema draft is [docs/data/schema.prisma](../data/schema.prisma).

```mermaid
erDiagram
  Hub ||--o{ User : "home hub"
  Hub ||--o{ Enrolment : "cohort"
  Hub ||--o{ Attendance : "records"
  Employer ||--o{ User : "staff"
  User ||--o{ UserSkill : "has"
  Skill ||--o{ UserSkill : "named"
  Skill ||--o{ CourseSkill : "taught"
  Skill ||--o{ OpportunitySkill : "required"
  Course ||--o{ CourseSkill : "teaches"
  Course ||--o{ Lesson : "contains"
  Course ||--o| Quiz : "final quiz"
  Quiz ||--o{ Question : "has"
  User ||--o{ Enrolment : "enrols"
  Course ||--o{ Enrolment : "offered"
  User ||--o{ LessonProgress : "progress"
  Lesson ||--o{ LessonProgress : "tracked"
  User ||--o{ QuizAttempt : "attempts"
  Quiz ||--o{ QuizAttempt : "scored"
  User ||--o{ Certificate : "earns"
  Course ||--o{ Certificate : "issued"
  User ||--o{ Attendance : "attends"
  Course ||--o{ Attendance : "session day"
  Employer ||--o{ Opportunity : "posts"
  Opportunity ||--o{ OpportunitySkill : "needs"
  Opportunity ||--o{ Application : "receives"
  User ||--o{ Application : "submits"
  User ||--o{ AuditLog : "actor"
```

Application status on the approved model is `SUBMITTED`, `IN_REVIEW`, `INTERVIEW`, `HIRED`, `REJECTED`, `WITHDRAWN`.

## Planned API

All under `src/pages/api/`. API responses send `Cache-Control: private, no-store` unless the path is on `PUBLIC_API_CACHE_PREFIXES` ([ADR-0045](../adr/0045-api-cache-private-no-store.md)).

| Prefix | Who | Role |
| --- | --- | --- |
| `/api/me` | signed in | Current user. First login provisions the row. Step-up routes are for admin and hub manager. |
| `/api/learn/*` | learner | Catalogue, enrol, lesson, progress, quiz, sync, certificate PDF |
| `/api/verify/[serial]` | public | Certificate check |
| `/api/jobs/*` | public read, learner apply | Opportunities and applications |
| `/api/employer/*` | employer | Profile, opportunity CRUD, review queue |
| `/api/hub/*` | hub manager | Roster, CSV import, attendance, CSV reports |
| `/api/admin/*` | admin | Users, approvals, skills, audit |
| `/api/health` | proxy and deploy | Database ping |

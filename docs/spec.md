Source of truth: Spec v0.13 (3 Dec 2026). Some internal planning details are removed from this public copy.
<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Future of Work (SLDTP): technical specification v0.13

| Project | SLDTP Skills-to-Jobs Platform ("Future of Work", FoW) for MoCTI, under the World Bank-funded Sierra Leone Digital Transformation Project |
| :---- | :---- |
| Owner | CTO, Christex Foundation. Changes go through the CTO. The FoW tech lead keeps the repo copy docs/spec.md in step, in the same PRs that implement a change |
| For | FoW tech lead, FoW delivery lead, and the agents working under them |
| Version | **0.13 (CTO clarifications, 3 Dec 2026\. First-load JavaScript means eager JavaScript per route, with a 200 KB gzipped eager and 500 KB gzipped total budget (D1). Notifications live at src/sldtp/platform/notifications. Six modules, no jobs module. Learn mapping recorded, and Quiz.kind marked as a new field. 0.12 recorded David decisions C4, C5, C6, Q5, 2 Dec 2026\. 0.11 recorded the CTO decisions on tech lead change request 1\. 0.10 recorded the CTO decisions on the tech lead change request. 0.9 recorded David's agreement, the Earncognito removal and payment recording in launch scope. 0.8 decided OD-1: Postgres on Neon. 0.7 made Q1 to Q12 decisions. 0.6 applied FoW Feature Decisions v0.3)** |
| Date | 3 Dec 2026 |
| Status | Agreed by David, 2 Dec 2026\. This is the primary technical document for FoW |
| Repo checked | christex-foundation/future-of-work, branch develop at e1c7be9 (PR \#41 merged 1 Dec 2026, 20:54 GMT). Earlier checks at c3b6ccae and 6b57b4ac are marked where they apply |

**Precedence. This spec is the primary technical document for how FoW is built. What FoW includes, what it does not, and when, lives in the [FoW Scope and Roadmap v0.5](https://docs.google.com/document/d/1ivASsB4LdOHr61MWo1dIWy9YhuSmCaIV4XI2jeWUO7Q/edit). If this spec and that document disagree on scope, the Scope and Roadmap and the latest dated David decision win. If they disagree on a technical fact, this spec wins and the other document is corrected. Which inherited Earn features FoW keeps, reshapes or removes is set by the FoW Feature Decisions sheet: v0.3, which David locked on 2 Dec 2026, and v0.4, which records his answers of 17:46 that day. This spec applies it. The readiness and self-hosted target is §23 of this spec. Repo ADRs follow this spec. Contract commitments come from the MoCTI contract, the ToR and SRD (Annex A), then the Inception Report. If this spec conflicts with the contract, the contract wins and the conflict is logged as an open decision in §18.2.**

**Scope. What FoW includes, and when, is in the [FoW Scope and Roadmap v0.5](https://docs.google.com/document/d/1ivASsB4LdOHr61MWo1dIWy9YhuSmCaIV4XI2jeWUO7Q/edit). See §1.2. This spec covers how FoW is built. The Release Roadmap v0.2 and the Build Plan v0.3 are drafts pending approval by David and the CTO.**

**Engineering standards.** Christex Engineering Practices (handbook) v1.3 applies to every PR and release. ADR-0019 records the FoW stack. Each place FoW deviates from a handbook default needs an ADR. §4 lists every deviation and its status.

How to read the tags:

* **\[Decided\] is settled, with who decided and when. \[Proposed\] was the CTO's recommendation, waiting for David. The remaining Proposed tags from v0.9 are now \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. \[Open\] waits on a decision listed in §18.2. Do not build on an open item as if it were settled.**

* **\[Measured\]** means a command was run and its output is quoted. **\[Inferred\]** means it follows from documents or code but was not run. **\[Assumption\]** means a number or choice without a source.

* \[Decided, David, 2 Dec 2026, Qn\] means David accepted the CTO suggestion for question Qn on the Questions tab of the Feature Decisions sheet. He confirmed each answer on 2 Dec 2026 (17:46).

* **R-nn are the readiness criteria in §23.** **G1 is cloud go-live. G2 is MoCTI data-centre (DC) acceptance in W34. Releases, agreed with the Delivery Lead and the tech lead: R0 Foundation; R1 March UAT and G1 production go-live; R2 Trainers ready; R3 Learner launch; R4 Stage 3; R5 Later items; R6 DC cutover and acceptance. The March UAT runs on production, using synthetic test accounts tagged at creation; their domain data is purged after UAT, and their audit rows are kept, flagged as synthetic and excluded from reports. MoCTI UAT scripts cover the learning journeys plus the job journeys J3 to J7, J13, J17 and J29. Crypto, referrals, credits and agents are out of the scripts \[Decided, David, 2 Dec 2026, C5\]. Staging remains the rehearsal environment.**

* **ADR-nnnn** are records in docs/adr/ in the repo.

Effort hours, staffing plans and internal planning figures are not in this spec, under David's standing rule. Change sizes are given in files and lines. Programme weeks (W1 \= 4 Jan 2027\) appear only where the contract sets them.

## 0\. Contract requirements that shape the platform

| Source | Requirement | Where this spec meets it |
| :---- | :---- | :---- |
| ToR §4(c), Deliverable 3 | Procure and customise an existing platform. Deploy, test and commission it at the MoCTI data centre | §1, §15 |
| SRD (Annex A) | Learning functions and job matching in one system. At least 300 concurrent users doing mixed activities | §1, §14 |
| ToR §9, GCC 27.2 | MoCTI's written approval before data goes to a third party, and of third-party licences | §8, §10, OD-6 |
| Inception Report D-1, D-2 | Privy and the EU error tracker approved as processors. Interim cloud hosting in Frankfurt agreed in writing | §7, §9 |
| Inception Report §4.1 | Cloud launch, live DC copy seeded W30, rehearsal W31, cutover by W33, acceptance W34, cloud kept as hot standby | §15 |
| Inception Report §4.1, SRD | WCAG 2.1 AA, multi-device use, offline learning | §1, §14, §19 |
| Inception Report §4.9 | Full source code at handover, AGPL v3 | §13 |
| SRD §3.4, Inception Report §4.1 and §12 | SMS reminders a day before in-person sessions, and SMS alerts | §21 |

## 1\. Scope and non-goals

### 1.1 What FoW is

FoW is Christex Foundation's fork of Superteam Earn (SuperteamDAO/earn, AGPL-3.0). It becomes Sierra Leone's national skills-to-jobs platform. The design target is **about 500,000 registered users** \[Decided, David, 30 Nov 2026\], with regional expansion later. The first contract use is SLDTP: 1,500 learners across 16 hubs from W21. SLDTP is an optional cohort inside the platform. Most users are freelancers and businesses outside it \[Decided, David, 2 Dec 2026\].

One Next.js app holds the whole platform (ADR-0003). There is no separate LMS. The app has four layers on one user record:

1. **Learning layer (skills module).** Courses, lessons with video, the placement assessment, stage summative assessments, progress, attendance and certificates \[Decided, CTO, D16 in the FoW Scope and Roadmap\]. Built in the fork, in src/sldtp/learning. Open to every talent user. Hub, district and attendance apply only to SLDTP cohort members (§5).

2. **Profile and credential layer. The talent profile is Earn's existing profile and the only profile. It gains a learning record: courses, certificates with QR verification, and course-verified skills. There is no separate learner profile \[Decided, David, 2 Dec 2026\].**

3. **Opportunity layer. Earn's job board, kept: businesses (Earn's Sponsors), listings (projects and bounties), applications and submissions, review, winners, credits, referrals, rankings, Pro membership and AI agents \[Decided, David, 2 Dec 2026\]. Users see a project as a job or opportunity, a bounty as a paid task, and a listing as an opportunity. The code keeps Earn's names \[Decided, David, 2 Dec 2026, Q1\]. This replaces the fresh build in ADR-0010. Training opportunities are courses with eligibility (CAT-05), not an Opportunity.kind \[Decided, CTO, 2 Dec 2026, change request 1\].**

4. **Administration layer.** In-app admin for users, businesses, posts, submissions, reports and credit disputes, with role-based access, an audit log and controlled CSV export \[Decided, David, 30 Nov 2026\]. No Airtable or Google Sheets.

### 1.2 What's in scope, and when

What's in launch, what follows after launch, and when it is due, lives in the [FoW Scope and Roadmap v0.5](https://docs.google.com/document/d/1ivASsB4LdOHr61MWo1dIWy9YhuSmCaIV4XI2jeWUO7Q/edit). That document is the single source of truth for scope. The Release Roadmap v0.2 and the Build Plan v0.3 are drafts pending approval by David and the CTO. This spec does not keep a second copy of those lists. Item IDs used here (OFL-\*, GAP-\*, HUB-CS-\*, ACC-\*, ATT-\*, and the other learning and platform IDs) are defined in the Scope and Roadmap. The slice lists and lanes in §20, including lane G (SRD gap builds) and lane H (hub content servers), are the build plan for those items, not a second scope list.

### 1.3 After launch

After-launch items and their triggers are in the Scope and Roadmap (its sections O and P, and the platform post-launch rows). This spec discusses them only where they change the architecture, for example the Redis job queue and Cloud Run workers in §3.2 and §9.

### 1.4 Architectural constraints from the non-goals

Non-goals and removed items are listed in the Scope and Roadmap (section P), not here. The ones that constrain the architecture, and that later chapters apply, are: no separate LMS or Moodle; no Kubernetes at the DC (one app container, §23, its section 3.1, and §15); no native store app or Play wrapper (an installable PWA instead, OFL-01d); no graded assessment attempts offline (§19.6); Privy rather than a self-built password login until handover (§7); and no upstream merge from Superteam Earn (ADR-0008). If a later chapter needs a constraint, it points at the Scope and Roadmap rather than restating the list.

## 2\. Users and roles

| Role | Who | Can |
| :---- | :---- | :---- |
| Talent user | Everyone. First sign-in creates one. A learner is a talent user who is learning | Profile and proof of work, apply and submit, learn and take assessments, earn credits and rankings, refer others, opt in to crypto payouts |
| Business member | Staff of a business (Earn's Sponsors and UserSponsors). An admin approves a new business before its first post goes live \[Decided, David, 2 Dec 2026, Q6\] | Post listings, review applications and submissions, pick winners, record hires, see applicants' certificates |
| Hub staff (a permission) | A talent user on a hub's staff list, usually the District Hub Trainer \[Decided, David, 2 Dec 2026, Q11\] | For that hub's SLDTP cohort only: enrolment, attendance, hub CSV import, roster, falling-behind alerts, hub announcements, voiding an expired attempt |
| Admin | MoCTI and Christex administrators. Replaces Earn's GOD role | Approve users, businesses and posts, work the report and credit-dispute queues, author courses, run reports and controlled export |
| MoCTI viewer | A MoCTI official given a viewer account by an admin \[Decided, CTO, 2 Dec 2026, change request 1\] | Read-only access to aggregate and programme data only. No personal data. Sessions are audit-logged. |

Roles live in our database, keyed by privyDid (ADR-0006). There is no LEARNER or EMPLOYER role \[Decided, David, 2 Dec 2026\]. User.role keeps Earn's values, with ADMIN replacing GOD. Business membership stays in UserSponsors. Hub staff and course staff are permissions held in the HubStaff and CourseStaff tables (§5). Each is scoped to one hub or one course \[Decided, David, 2 Dec 2026, Q11\]. Admins and hub staff confirm sign-in with Privy's emailed one-time code. Every admin read of personal data and every export leaves an AuditLog row. MoCTI viewer \[Decided, CTO, 2 Dec 2026, change request 1\]: a read-only role for aggregate and programme data only, with no personal data. An admin creates each account, and every session is audit-logged. ADR-0006 is amended to add it.

AI agents are access that is not a person. An agent holds an API key in Earn's Agent table, bound to the user who claimed it. Agents read listings, comment and submit, as built \[Decided, David, 2 Dec 2026\]. Agent submissions spend submission credits like people's do and show as agent work to the business \[Decided, David, 2 Dec 2026, Q12\]. Keys are hashed at rest, rate-limited per key, and revocable by the owner and by an admin. A key never grants admin, business or hub rights.

Course Q\&A (GAP-06). Course authors, who are admins, answer and moderate by default. An admin can add a hub trainer or a business expert per course. Standing rule: the admin adds each hub's District Hub Trainer to the courses that hub's cohort takes. No new role. A business does not answer course Q\&A unless an admin adds it \[Decided, David, 2 Dec 2026, C4, closing Q11 / GAP-06\].

Wherever later chapters say hub manager or District Hub Trainer, read hub staff as defined here.

## 3\. Architecture

### 3.1 Context

![FoW context at launch][image1]

flowchart TB  
  U\[Users and agents\] \--\>\|HTTPS\| APP\[FoW Next.js app on Vercel fra1\]  
  APP \--\> DB\[(Database, OD-1)\]  
  APP \--\> RL\[(Upstash Redis EU)\]  
  APP \--\> SaaS\[Privy, Resend, Cloudinary, Sentry EU, PostHog EU, OpenRouter, ipapi\]  
  APP \--\> Crypto\[Solana RPC, Jupiter, CoinGecko\]  
  APP \-.-\> Later\[Cloud Run workers, NCRA\]

The database is Postgres on Neon \[Decided, David, 2 Dec 2026, OD-1\]. The repo runs MySQL 8.4 until the Neon PR in the keep-list cleanup.

### 3.2 Containers and deployables

| Deployable | What | Where |
| :---- | :---- | :---- |
| app | Next.js 16.4.6 standalone build, React 19.2.4, TypeScript 5.8, Node 24\. Pages Router for pages and API routes (ADR-0014) | Vercel fra1 now. Docker image app target at the DC (ADR-0024) |
| migrate | Prisma CLI plus prisma/migrations. Runs prisma migrate deploy and exits | CI and the DC, never inside the app container |
| Database | The database is Postgres on Neon, through Prisma with @prisma/adapter-pg \[Decided, David, 2 Dec 2026, OD-1\]. The app connects with Neon's pooled connection string (DATABASE\_URL). Migrations use the direct connection string (DATABASE\_URL\_UNPOOLED). Until the Neon PR in the cleanup, the repo and the interim cloud database are MySQL 8.4 (ADR-0005 and ADR-0024, which ADR-0031 in that PR supersedes on the engine). | Neon in aws-eu-central-1 (Frankfurt), MySQL until the Neon PR. At the DC: PostgreSQL 17 (OD-1) |
| Rate-limit store | Upstash Redis, Frankfurt. Optional per ADR-0022 | Upstash now. Redis 7 plus serverless-redis-http at the DC |
| Workers (after launch) | Hono service draining a BullMQ queue | Cloud Run europe-west1, container |
| pack-build | Scheduled job that builds signed, versioned content packs and manifests from published lessons | Scheduled GitHub Actions job (ADR-0033), writing packs to a GCS bucket in europe-west1. Cloud Run is not used for packs at launch. §22 |
| hub-content | Small content-pack server at each district hub: pulls signed packs when online, serves them on the hub LAN over HTTPS | A Linux box on the hub LAN, running the published container image. Not the app origin. §22 |

There is one app process in the cloud. A new standalone cloud service defaults to Hono and needs an ADR before it is added (ADR-0019). The hub content server (§22) is a separate on-LAN deployable and also needs an ADR.

### 3.3 Code structure

* New product code lives in src/sldtp/, split by six modules: auth, learning, skills, hubs, admin and platform (ADR-0009). There is no jobs module; the job board stays a feature in the kept Earn code. Kept Earn code stays where it is, in src/features, src/pages and src/app. It moves into src/sldtp/ only when a domain is rewritten \[Decided, David, 2 Dec 2026, Q8\]. Pages and API routes stay thin and call module functions.

* The keep-list cleanup (FND-09) replaces the allowlist strip in ADR-0007. It deletes only what Feature Decisions v0.3 removes: grants, hackathons, Superteam chapters and their member data, the activity feed and submission likes, Sumsub KYC, Earncognito, Airtable and Google Sheets sync, ZeroBounce, Google Analytics, the X login, the Telegram alert bot and the Superteam pages. Everything else stays. At e1c7be9 it removes 219 of 1,229 code files and keeps 1,010. Removed public URLs redirect where a kept page replaces them and return 404 otherwise \[Decided, David, 2 Dec 2026\]. The FoW Cleanup Plan v0.3 lists the exact paths and the PR order. Of the kept files, 140 call Prisma and 10 hold raw SQL \[Measured, Appendix A.11\].

* The cleanup has not run yet. docs/strip/allowlist.txt and the strip checker describe the old 114-file strip. The cleanup PR replaces them with a removal list and a check that no removed file comes back.

* FND-09 ends with a fresh baseline: one new prisma/schema.prisma for the kept tables (§5) and one first migration, 0000\_baseline, generated from it. The MySQL 0\_init from PR \#26 goes. GET /healthz is a Pages Router API route at `src/pages/api/healthz.ts` (public URL `/healthz`). R-01 must keep passing.

### 3.4 Request path

1. The browser loads a server-rendered page from Vercel fra1.

2. The browser signs in with the Privy SDK and gets a Privy access token.

3. API calls carry the token as a bearer header (src/lib/api.ts). The server verifies it with PRIVY\_VERIFICATION\_KEY and loads the user and role from the database.

4. A rate limiter keyed on the client IP runs first on public routes (ADR-0022). On Vercel the key is the rightmost hop of x-vercel-forwarded-for. At the DC it is the address from TRUSTED\_PROXY\_IPS.

5. Module functions read and write the database through Prisma, and call outside services at the boundary only.

### 3.5 Trust boundaries

* Browser to app: TLS, security headers (ADR-0023), CSRF-safe bearer tokens, zod validation at every handler.

* App to database: TLS required, least-privilege app role, append-only AuditLog (handbook "Database roles").

* App to hosted services: server-side keys only. NEXT\_PUBLIC\_\* values are public by definition and hold no secret.

* Cloud to DC: replication over TLS on an IP allowlist or a site-to-site VPN (R-28, §15).

## 4\. Alignment with the Christex stack

David asked whether FoW should align with the Christex stack. The handbook's fork rule says a fork keeps its upstream's stack, recorded in an ADR, and new standalone modules follow the defaults. FoW is a special case. The keep-list cleanup keeps most of Earn's job platform (1,010 code files, §3.3), and the learning layer is new code in src/sldtp/. There is no upstream merge. So the fork rule protects little, and each choice is judged on its own cost and benefit.

| Area | FoW today (c3b6ccae) | Christex default | Recommendation |
| :---- | :---- | :---- | :---- |
| Database | MySQL 8.4 through Prisma 7.4.2, @prisma/adapter-mariadb (ADR-0005, ADR-0024) | Neon Postgres, aws-eu-central-1 | **Switch to Neon Postgres in the keep-list cleanup, as its own PR after the removals and before the FND-09 baseline \[Decided, David, 2 Dec 2026, OD-1\]. Size M (§6)** |
| Sign-in | Privy | Better Auth (@christex/auth) in the project's Postgres | Keep Privy \[Decided, David, 30 Nov 2026\]. ADR-0006 and ADR-0017 record the deviation |
| Frontend | Next.js 16.4.6, React 19.2.4, Pages Router (ADR-0014) | Next.js with React | Aligned. Keep Pages Router. Moving to the App Router buys nothing for this contract and costs a rewrite of every kept page |
| Backend services | None. API routes in the one Next.js process | Hono for JS and TS services | Aligned. The post-launch queue worker is a Hono container on Cloud Run europe-west1, with its own ADR |
| Lint and format | oxlint and oxfmt. CI lints but does not check format | Biome, lint and format checks required in CI | **Switch to Biome in the cleanup PR \[Decided, David, 2 Dec 2026\]. Add the format check to CI** |
| Packages | pnpm 10.34.9, packageManager set, frozen lockfile | pnpm | Aligned. ADR-0019 still says there is no packageManager field. Correct it |
| Runtimes | .nvmrc \= 24, engines \= \>=24 \<25. No mise.toml | mise pins runtimes in mise.toml | **Add mise.toml** with Node 24 and pnpm 10 \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. Keep .nvmrc only if Vercel needs it |
| Errors | Not installed yet. R-04 requires Sentry EU | Sentry | Aligned target. Sentry EU (de.sentry.io) is in progress with the tech lead |
| Analytics and logs | posthog-js (US host), Google Analytics, next-axiom | Sentry plus JSON logs | **PostHog EU only \[Decided, David\]. PostHog surveys stay \[Decided, David, 2 Dec 2026\]. Remove GA and Axiom. Logs are JSON on stdout (R-06)** |
| Media | Cloudinary (cloudinary 2.8) | No default | Keep Cloudinary for launch. It gives image transforms and adaptive video streaming for lesson video on slow links. A new Christex account. Data region in OD-7 |
| Cache and rate limits | Upstash REST, optional (ADR-0022). ioredis and BullMQ still imported for email and agent queues | Upstash EU for Redis | Aligned. Production gets its own Christex Upstash store in Frankfurt. REDIS\_URL and AGENT\_REDIS\_URL stay unset until the post-launch queue |
| Email | Resend 6.4 | No default | Keep Resend until MoCTI provisions its mail server, then move to it \[Decided, David, 1 Dec 2026\]. New Christex account, verified domain, EU sending region. The email provider interface (§8) keeps the swap cheap |
| Hosting | Vercel fra1. Docker standalone image for the DC (ADR-0024) | Vercel fra1, Cloud Run europe-west1, containers | Aligned |
| Branching | develop is the next release. CI triggers on main, develop, and release/**. The main-branch gate allows only release/* and hotfix/* (ADR-0047) | develop, release/x.y, tags, one required check named ci | **Adopted.** Release PRs open from release/x.y, not from develop \[Decided org-wide, 30 Nov 2026; H7, 8 Dec 2026\] |
| Environments | Preview shares DATABASE\_URL, the three Privy variables, the three Cloudinary variables and both RPC URLs with production \[Measured, Vercel variable names\] | Previews never get a staging or production secret, and use synthetic data | **Separate every preview and staging key** (§16) |
| Builds | One next build per environment, because NEXT\_PUBLIC\_\* and APP\_ENV are baked in (ADR-0021, ADR-0024) | Build once and promote one artefact where the platform allows | Accepted deviation, already recorded in ADR-0024 |
| Table names | PascalCase models and columns | snake\_case tables and columns | Map to snake\_case with @@map and @map in the fresh baseline \[Decided, David, 2 Dec 2026\]. The baseline is a reset, so this is the one cheap moment. The 15 kept raw SQL calls are rewritten in the same PR (§6.3) |
| Licence | AGPL-3.0 | AGPL-3.0 or Apache-2.0. A fork of AGPL code stays AGPL | Aligned |

## 5\. Data model

The target model is the kept Earn schema plus the learning tables and a few new tables, in one fresh baseline (FND-09) \[Decided, David, 2 Dec 2026, Feature Decisions v0.3\]. It replaces both the 42 inherited models and the 19-table design in docs/data/schema.prisma. Earn's Sponsors, Bounties and Submission are the job tables. The design's Employer, Opportunity, OpportunitySkill and Application are dropped, because FoW keeps Earn's way of applying (F-36). The prototype has 40 tables and 65 foreign keys and applies cleanly to PostgreSQL 17.12 \[Measured, Appendix A.12\]. The Payment table linked to Submission (ADR-0030) is not in the PR 7 baseline; it is added in R1 by the additive migration R1-DB-01, so the PR 7 baseline is the 40-table prototype (CTO ruling, 8 Dec 2026). Later roadmap tables are not added to the baseline.

Removed with their features: Grants, GrantApplication, GrantTranche, Hackathon, SubscribeHackathon, TelegramUser, Chapter, People, MemberInvite, PublicJoinOtp, CommunityEarning, Event, Job, VcExternalGrant, LumaEventReview, StatsSlackMessage, RegionSnapshot, LegacyGdpEarning, and Account, Session and VerificationToken, which served the X login. User loses hackathonId, peopleId, emailVerified, linkedTwitter and the kyc columns.

The SLDTP cohort record. Districts and hubs belong only to the learning side and to the 1,500 SLDTP participants. Joining the cohort is optional \[Decided, David, 2 Dec 2026\]. Sign-up never asks for hub or district. A CohortMember row is created only when a talent user joins the cohort in the Learn section, by hub CSV import (HUB-02), or by hub staff at enrolment. It holds hubId, district, ageBand, the consent-gated gender and disabilityWgss with demographicsConsentAt, status, joinedAt and leftAt. Everything on the hub side reads from it: attendance, hub rosters, hub reports, falling-behind alerts, hub announcements, hub-only posts (F-32) and the InclusionReport view. Enrolment has no hubId. Hub-scoped course reports join Enrolment to CohortMember. The job board keeps Earn's region field.

![Target data model][image2]

| Area | Tables |
| :---- | :---- |
| Identity, access and audit | User (Earn's, with referral, wallet, Pro, credit and consent fields, and no hub or district), UserInvites, BlockedEmail, Agent (API keys), AuditLog, Report (new) |
| SLDTP cohort (optional) | Hub, CohortMember (new), Attendance, HubStaff (new) \[Decided, David, 2 Dec 2026, Q11\] |
| Skills and learning | Skill, UserSkill, Course, CourseSkill, CourseStaff (new) \[Decided, David, 2 Dec 2026, Q11\], Lesson, Quiz, Question, Enrolment, LessonProgress, QuizAttempt, Certificate. PracticeResult and ProgressEventReceipt (§19) are deferred from the PR 7 baseline (ADR-0032) and added later by additive migration |
| Jobs (kept from Earn) | Sponsors, UserSponsors, Bounties, BountiesTemplates, Submission, SubscribeBounty, Comment, Scouts, PoW, Placement (new) |
| Credits, rankings, payments and email | CreditLedger, TalentRankings, TokenMetadata, Payment (new, linked to Submission, ADR-0030; added in R1 by R1-DB-01, not in the PR 7 baseline), ProPerks, emailLogs, ResendLogs, EmailSettings, UnsubscribedEmail |

Learn data mapping. Stage is Course.stage. Module is Lesson.section. Programme and Track are labels only; they are not tables. Quiz.kind is not in the current schema. Where this spec uses quiz kinds (PLACEMENT, STAGE, COURSE, PRACTICE), Quiz.kind is a new field to add, as a build item, not an existing column \[Decided, CTO, 3 Dec 2026\].

Rules that hold on either engine:

* Real foreign keys (65 in the prototype), with cascade only for join and progress rows, and restrict for evidence (certificates, submissions, placements, audit). Earn's code was written with no foreign keys in the database, so the cleanup checks every kept delete path (listing, business, submission, comment, user) against the new keys.

* Migrations only, expand then contract. prisma db push only against the empty CI database.

* User erasure anonymises the User row and clears the CohortMember demographic fields. It never hard-deletes the User.

* National ID is a keyed HMAC plus the last four characters, never cleartext (data-model-final §2.1). NIN checks are post-launch. The kyc columns from Sumsub go.

* disabilityWgss lives on CohortMember and is read only through the InclusionReport view (ADR-0016).

* **Email, username, slugs and referralCode are stored lower-cased and checked at the boundary \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. On Postgres a plain unique index is case-sensitive (§6.8, finding F1). The kept schema has 24 unique text columns.**

* Identifiers are strings (Earn's uuid, and cuid in new tables), except AuditLog.id, which is a BIGINT sequence. §6.8 F4 covers what that means for replication.

New tables in the baseline: CohortMember, Placement (SRD placement tracking, written when a business records a hire), Report (users report posts and people), HubStaff and CourseStaff. Payment (linked to Submission; shape in ADR-0030) is not in the PR 7 baseline; it is added in R1 by the additive migration R1-DB-01 (CTO ruling, 8 Dec 2026). User gains consentAt and consentVersion for the terms in force. Rankings are recomputed in the app from course-verified skills and completed jobs into Earn's TalentRankings table \[Decided, David, 2 Dec 2026\].

Roadmap items without a section in this spec. Where a Scope and Roadmap row has no section here, that row defines the behaviour. The tech lead writes a short design note in the slice's PR. New tables for those items are additive migrations (R-18). The PR 7 baseline is the 40-table prototype; Payment is not in it and is added in R1 by the additive migration R1-DB-01 (CTO ruling, 8 Dec 2026). PracticeResult and ProgressEventReceipt are not in it; they are added later by additive migration (ADR-0032). docs/data-model-final.md is updated in the baseline PR to show the 40 tables. Further changes to it and to this section go by change request. Any new external service or storage pattern needs an ADR.

## 6\. Database: should FoW move to the Christex standard?

### 6.1 The question

Today the repo runs Prisma on MySQL. ADR-0005 and ADR-0024 (both amended 1 Dec 2026\) record that as-built deviation as MySQL 8.4 LTS in the cloud and at the DC. Those ADRs do not close OD-1. The Christex standard is Neon Postgres. The handbook lets a fork keep its upstream's database, with an ADR. David asked whether FoW should align. He decided on 2 Dec 2026: move to Postgres on Neon (OD-1).

**Decision \[Decided, David, 2 Dec 2026, OD-1\]: move FoW to Postgres (Neon Scale, aws-eu-central-1 in the cloud, PostgreSQL 17 at the DC). Prisma uses @prisma/adapter-pg. The app connects with Neon's pooled connection string (DATABASE\_URL). Migrations use the direct connection string (DATABASE\_URL\_UNPOOLED). The move is done in the keep-list cleanup as its own PR, after the removal PRs and before the fresh baseline (FND-09). It is size M, about 35 files (§6.2, §6.3). Keep the restored Railway MySQL only as the interim production database until the baseline release. Nothing is carried over from it \[Decided, David, 2 Dec 2026, FND-01\]. The rest of §6 gives the evidence. §6.11 records the MySQL path that was not taken.**

### 6.2 Evidence: every MySQL-specific thing in the repo

Re-measured on 2 Dec 2026 at e1c7be9 against the v0.3 keep-list, excluding src/generated/ and tests. The middle column is the v0.5 count of the whole tree at c3b6ccae. Scripts are in Appendix A.11 \[Measured\]. Q9 asked for this re-measure on the v0.3 keep-list before OD-1 is decided \[Decided, David, 2 Dec 2026, Q9\]. David then decided OD-1 on 2 Dec 2026: Postgres on Neon (§6.1).

| Item | In today's tree | In the kept code (v0.3 keep-list, e1c7be9) |
| :---- | :---- | :---- |
| Prisma models in prisma/schema.prisma | 42 models, 20 enums | 21 Earn models kept, 21 removed. With the learning and new tables: 40 tables, 65 foreign keys (A.12). The PR 7 baseline is those 40 tables; Payment is not in it and is added in R1 by the additive migration R1-DB-01 (CTO ruling, 8 Dec 2026). PracticeResult and ProgressEventReceipt are later additive (ADR-0032) |
| @db.\* native types | **174** (Text 38, Char(36) 25, VarChar(255) 22, Decimal(15,2) 22, VarChar(100) 19, VarChar(50) 15, VarChar(500) 11, Date 4, 16 other VarChar and Char sizes, Decimal(9,2) 1, **LongText 1**) | **35 in the kept schema (Text 23, VarChar 10, Decimal(9,2) 1, Date 1). All valid on Postgres** |
| Fulltext indexes (@@fulltext) | **0** | 0 |
| relationMode \= "prisma" | **1** (no foreign keys in the database) | 0\. The baseline uses foreignKeys on either engine |
| Referential actions Postgres rejects under relationMode \= "prisma" | **4** onDelete: NoAction | 0\. The 2 kept NoAction rules are valid with real keys |
| Raw SQL calls | **17 calls in 11 files**: 10 \$queryRaw, 6 \$queryRawUnsafe, 1 \$executeRawUnsafe. One is the portable SELECT 1 in /healthz | **16 calls in 10 files: 9 \$queryRaw, 6 \$queryRawUnsafe, 1 \$executeRawUnsafe. One is SELECT 1 in /healthz. The other 15 name tables unquoted in mixed case** |
| MySQL-only SQL in those calls | JSON\_CONTAINS 5, JSON\_EXTRACT 5, JSON\_QUOTE 5, JSON\_OBJECT 4, JSON\_ARRAY 1, DATE\_FORMAT 1, IF( 1, ON DUPLICATE KEY 1\. Plus ? placeholders in the unsafe queries, \= 1 and \= 0 on booleans, and unquoted mixed-case table names | JSON\_CONTAINS 5, JSON\_EXTRACT 5, JSON\_QUOTE 5, JSON\_OBJECT 4, JSON\_ARRAY 1 (search, scouting), DATE\_FORMAT 1 (talent page), IF( 1 and ON DUPLICATE KEY 1 (scouting), CAST AS SIGNED 2 (business dashboard). All in 5 files |
| Raw SQL migration files | 0\_init (1,074 lines of MySQL DDL) | The MySQL 0\_init goes. The InclusionReport view is ported (A.4) and reads CohortMember |
| JSON queries through Prisma | **16 in 5 files**: 15 path: '\$\[\*\].skills' or '\$\[\*\].subskills' with array\_contains, 1 string\_contains. MySQL JSONPath wildcards. On Postgres the Prisma path type is string\[\] with no wildcard \[Measured, generated client\] | 11 JSONPath wildcards in 3 files, and 12 array\_contains or string\_contains filters in 4 files. Moving skills onto Skill and UserSkill (F-15) removes most of them |
| String filters whose case rules change | **20 in 10 files** (contains, startsWith, endsWith). MySQL's \_ci collation ignores case, Postgres does not | 16 in 7 files (search, leaderboard, members, tokens, image cleanup, slugs). None set mode: 'insensitive' |
| Collation | utf8mb4\_unicode\_ci on all 42 tables in 0\_init. Case-insensitive unique keys and LIKE \[Measured on MariaDB 11.8\] | Kept code relies on it for 24 unique text columns (email, username, slugs, referralCode) and the 16 filters above |
| Driver adapters | @prisma/adapter-mariadb and @prisma/adapter-planetscale in src/prisma.ts. mysql2 in 10 seed scripts under scripts/ | src/prisma.ts is kept and rewritten. 8 kept seed scripts use mysql2 |
| PR \#26 MySQL plumbing | prisma/migrations/0\_init and migration\_lock.toml (provider \= "mysql"), the mysql:8.4 service and drift check in the CI check job, mysql:// build ARGs in the Dockerfile (2) and the CI image job (2) | Same |
| PR \#25 (database TLS for the MariaDB adapter) | Held unmerged. Close it: OD-1 picked Postgres | Replaced by Postgres TLS (sslmode=require) if we switch |

**What the counts mean. The v0.5 finding that the kept code has no raw SQL no longer holds. The v0.3 keep-list keeps 345 Prisma call sites in 140 files. Almost all are plain Prisma calls that run the same on Postgres. The switch work sits in 29 files: 10 with raw SQL, 4 with MySQL JSON filters, 7 with case-sensitive string filters, and the 8 mysql2 seed scripts and src/prisma.ts, with some overlap \[Measured\]. About half of the raw SQL and JSON files are rewritten anyway by kept reshapes: skills on the taxonomy (F-15), candidate matching (F-46), the hub roster (F-47), and the grant references the cleanup removes \[Inferred\].**

### 6.3 Change size for a switch to Postgres

**At the cleanup baseline (recommended): size M. About 35 files and roughly 800 to 1,200 changed lines, plus docs \[Inferred from the counts in §6.2\]:**

1. Schema (S). prisma/schema.prisma: in the Neon PR (cleanup PR 6), provider \= "postgresql" and relationMode stays "prisma". PR 7 switches to relationMode \= "foreignKeys" (real foreign keys, with indexes) in 0000\_baseline. The kept schema needs no other change \[Measured: prisma validate passes, and migrate diff \--from-empty gives 40 tables and 65 foreign keys, applied cleanly to PostgreSQL 17.12, A.12\].

2. prisma/migrations: the Neon PR deletes the MySQL 0\_init and migration\_lock.toml from PR \#26 and does not generate a baseline; CI applies the schema from empty. PR 7 generates the Postgres baseline 0000\_baseline.

3. The InclusionReport view: port to Postgres (-\>\>, ::int, double quotes) and point it at CohortMember. Done and tested in Appendix A \[Measured\].

4. src/prisma.ts: replace the MariaDB and PlanetScale adapters with @prisma/adapter-pg and pg. One code path for Vercel and the DC. The app uses the Neon pooled URL, migrations use the direct URL.

5. package.json: remove @prisma/adapter-mariadb and @prisma/adapter-planetscale, add @prisma/adapter-pg and pg.

6. .github/workflows/ci.yml: replace the mysql:8.4 service with postgres:17, and point the migrate-deploy and drift check at it. The drift check command stays the same.

7. Dockerfile and the CI image job: change the four mysql:// build ARGs to postgresql://.

8. Case rules (S). Lower-case email, username, slugs and referralCode at the boundary, with CHECK constraints in the baseline (F1). Add mode: 'insensitive' to the 16 string filters in 7 files.

9. Raw SQL (M). Rewrite 15 calls in 9 files: quoted or snake\_case table names, \$1 placeholders in the unsafe queries, jsonb operators for JSON\_CONTAINS, JSON\_EXTRACT and JSON\_QUOTE, to\_char for DATE\_FORMAT, CASE for IF(, ON CONFLICT for ON DUPLICATE KEY, and ::int for CAST AS SIGNED. The search route (5 calls) and scouting are the largest.

10. JSON skill filters (S to M). 23 filters in 4 files move to the Skill and UserSkill tables with F-15. If F-15 is late, they become jsonb\_path\_exists in raw SQL.

11. Seeds (S). Port the 8 kept mysql2 seed scripts to the Prisma client, or retire the ones the cleanup no longer needs.

12. Regression (M). Run the kept job-board journeys on postgres:17 in CI: post, apply, submit, review, winners, credits, referrals, search, scouting and the agent API. This is the main hidden cost.

13. AuditLog.id: keep the BIGINT sequence and add a sequence sync step to the cutover runbook, or change it to a string id (F4).

14. Close PR \#25. Postgres TLS is a connection-string setting.

15. Docs: ADR-0005, ADR-0024, ADR-0019, deployment.md, components.md, data-model-final.md, §23 and the Inception Report (§6.10).

**If deferred until after the baseline (not recommended). The same 29 files, plus a data move of live UAT and learner data from MySQL to Postgres, a second cutover and a second replication rehearsal. Doing it inside the cleanup avoids all three, and half of the files are open in the cleanup anyway.**  
**Verdict. Size M. Do it during the cleanup, as its own PR straight after the removal PR and before 0000\_baseline reaches any shared database \[Decided, David, 2 Dec 2026, OD-1\].**

### 6.4 Data from the old Railway MySQL

The site has returned HTTP 500 since 14 Sep 2026\. David controls the Railway account and decided to restore it to bring the site back \[Decided, David, 1 Dec 2026\]. The restore is waiting for Railway access.

What it probably holds \[Inferred\]: the Superteam-schema data from the FoW pilot with UN ITC and MoCTI. The Inception Report cites more than 450 youth onboarded and 974 completed task submissions. Nobody has row counts yet.

Decision \[Decided, David, 2 Dec 2026, FND-01\]: nothing is carried over from the interim MySQL database into FoW. Every user and business signs up fresh. This closes OD-10. FND-01 covers only the interim MySQL and pilot data, not hub training records. Hub training records that have a lawful basis are imported into the 24-month history in R3, provided MoCTI supplies the records and the lawful basis before R3 sizing (through David only). Otherwise history starts at go-live for that hub \[Decided, David, 2 Dec 2026, C6\]. These steps still protect the old data until it is deleted:

1. Take an encrypted logical dump before anything else touches it. Store it in a Christex-owned EU bucket, with access limited to the CTO and the tech lead.

2. Rotate the Railway database password. The paused [internal planning detail removed] project exposed it.

3. Run an inventory: row counts per table, newest createdAt and updatedAt, and the count of users with at least one submission.

4. Classify the data:

| Data | Keep? | Why |
| :---- | :---- | :---- |
| User email, name, location, skills | No (FND-01). Pilot users sign up again | Collected under the pilot's terms with Christex. MoCTI becomes controller in FoW. Not imported |
| Sponsors | No (FND-01). Businesses register again | An admin approves each new business before its first post \[Decided, David, 2 Dec 2026, Q6\] |
| Bounties, Submissions, grants, comments | No (FND-01). Archived with the dump | Not carried over. A user can ask for an export of their own work from the archive |
| KYC columns and old payment rows | No. Delete with the archive at its retention date | Not needed. Highest risk. Wallet addresses come back only when a user opts in to crypto payouts again |

5. No rows move, so there is no copy script and no orphan check on the old schema (FND-01).

**Engine effect. None. ADR-0005 already makes the baseline a reset, and FND-01 carries nothing over.**

**The interim database. The restored Railway MySQL serves the current site only until the baseline release. Then it becomes read-only, is dumped and archived, and is deleted at the agreed retention date. The tech lead's production prisma migrate diff and prisma migrate resolve \--applied 0\_init steps do not apply, because FoW moves to Postgres (OD-1). Skip them and keep the dump.**

### 6.5 Replication to the MoCTI data centre

|  | MySQL 8.4 GTID (§23, its section 3.7) | Neon logical replication to self-hosted Postgres 17 |
| :---- | :---- | :---- |
| Mechanism | Binary log, row format, auto-position | pgoutput publication and subscription |
| Schema changes | Replicate with the data | **Do not replicate.** Replication stops until the subscriber has the same columns, then resumes with no loss \[Measured, F3\] |
| Sequences | Replicate | **Do not replicate.** The subscriber's sequence stays at its start value \[Measured, F4\] |
| Managed-side support | Vendor must allow an external replica to read the binlog over TLS, and later act as a replica of the DC. Amazon RDS for MySQL does both. PlanetScale does neither | Neon supports both directions: publisher to an external subscriber, and subscriber of an external publisher |
| Outage tolerance | Binlogs kept 7 days (§23, its section 3.5) | **Neon removes an inactive slot after about 40 hours.** A longer DC link outage means a reseed |
| Cost side effect | None | A connected subscriber keeps the Neon compute awake. FoW production is always on anyway |
| Reverse direction after cutover | Cloud becomes a replica of the DC | Neon subscribes to a publication on the DC |
| Tested here | No MySQL 8.4 server on the box. caching\_sha2\_password over TLS with the MariaDB adapter is untested (PR \#25 open) | Yes, two local Postgres 17 clusters (Appendix A) |

**Verdict.** MySQL GTID is simpler to run. Postgres logical replication works and was tested, but needs three runbook rules: apply migrations to the subscriber first, sync sequences at the switch, and alert on replication lag so a 40-hour outage never happens unnoticed. With those rules the cutover in §15 is safe on either engine.

### 6.6 Running cost at about 500,000 users

Sizing \[Assumption\], re-estimated for the v0.3 kept schema: 10% daily active users, peak around 150 to 250 requests per second including agent API reads, and 25 to 40 GB of data in year one, indexes included. [internal planning detail removed]

What grows the data \[Assumption\]. Learning is open to every talent user, not only the 1,500 cohort members. The full learning path (placement tests, assessments, certificates) is open to everyone. Non-cohort users are reported separately from the 1,500-person cohort in MoCTI reports \[Decided, David, 2 Dec 2026, Q5\]. Year one: about 500,000 users at about 3 KB each (1.5 GB). About 250,000 submissions with answers and links (1.3 GB). Comments, credit ledger, rankings, proof of work and listings (about 1 GB). Learning progress and sync receipts for about 100,000 learners (2.5 GB). AuditLog (1.5 GB). Email logs, the largest driver, at about 20 emails a user with a send row and a delivery row each (up to 10 GB). Indexes add 50 to 80%. A 90-day retention on emailLogs and ResendLogs keeps the total near 25 GB. Without it the total nears 40 GB. Compute grows with writes (submissions, credits, email logs, sync batches) and agent reads, so plan 2.5 CU on average with autoscaling to 4\.

| Line | Neon Scale (Postgres) | Amazon RDS for MySQL 8.4 (Frankfurt) |
| :---- | :---- | :---- |
| Production | 2.5 CU average, always on, autoscaling to 4 at peaks: [internal planning detail removed] | db.m7g.large Multi-AZ, [internal planning detail removed] \[Inferred, twice the large rate\] |
| Storage and restore | [internal planning detail removed] | [internal planning detail removed] |
| Staging | Branch, 0.25 CU, scales to zero: [internal planning detail removed] | db.t4g.small single-AZ: [internal planning detail removed] \[Assumption\] |
| Previews | One branch per PR, scale to zero: [internal planning detail removed] | None available. Previews would share staging or have no database |
| **Total** | [internal planning detail removed] | [internal planning detail removed] |

Cost does not decide this. At the v0.3 load the two stay close, and RDS needs a size step before Neon does \[Inferred\]. Neon's per-PR branches give something RDS cannot: isolated preview databases with synthetic data, which the handbook requires. Neon's Scale plan is needed for the uptime SLA, 30-day restore history (R-10), IP allowlisting and private networking.

At the DC, both engines are free software. §23 (its section 3.9) sized the database disk at 200 GB, about 10 times an assumed 20 GB of data. At 25 to 40 GB the same rule needs about 400 GB. §23 stays as-built, so this is an open item for the tech lead (§18.2).

### 6.7 Prisma support, managed EU options and upstream cost

* **Prisma.** Postgres is Prisma's most complete connector: mode: 'insensitive', full JSON filters, @prisma/adapter-pg and @prisma/adapter-neon. MySQL is fully supported, but FoW reaches it through the MariaDB adapter, with TLS and MySQL 8.4 authentication untested (PR \#25).

* **Managed EU Postgres.** Neon aws-eu-central-1 (standard). Fallbacks: Amazon RDS or Aurora for PostgreSQL in eu-central-1, Google Cloud SQL in europe-west1.

* **Managed EU MySQL 8.4.** Amazon RDS for MySQL in eu-central-1 meets the GTID replication condition. Aiven and Google Cloud SQL need checking against it. PlanetScale fails it.

* **Upstream cost.** No upstream merge, only cherry-picks \[Decided, David\]. Upstream has 282 commits since the merge base 4b9492b9d, and 10 of them touch prisma/schema.prisma \[Measured\]. None of those apply after the baseline replaces the schema. The 114 kept files have no raw SQL. The engine has no effect on cherry-pick cost \[Inferred\].

### 6.8 Adversarial review of the switch

Each finding below came from a run, not a reading. Commands and outputs are in Appendix A.

| \# | Finding against Postgres | Run result | Breaks the switch? | Fix |
| :---- | :---- | :---- | :---- | :---- |
| F1 | A unique email index on Postgres accepts A@X.SL next to a@x.sl. MySQL's \_ci collation rejects it | Postgres: both rows stored. MariaDB 11.8 utf8mb4\_unicode\_ci: ERROR 1062 Duplicate entry | Yes, if ignored. Two accounts for one learner | Lower-case email at the boundary and add CHECK (email \= lower(email)), or a unique index on lower(email) (tested: rejects the duplicate) |
| F2 | The inherited JSON filters use MySQL JSONPath wildcards (\$\[\*\].skills). Prisma's Postgres client types path as string\[\] | path?: string\[\] in the generated Postgres client | Yes in the kept code: 11 wildcards and 12 array\_contains or string\_contains filters in 4 files | Move skill matching to the Skill and UserSkill tables with F-15. Until then, jsonb\_path\_exists in raw SQL |
| F3 | Schema changes do not replicate. A column added on the publisher only stops replication | DC log: logical replication target relation "public.Hub" is missing replicated column: "region". Row arrived after the DC migrated | Yes, if ignored. Replication stalls | Runbook rule: run prisma migrate deploy on the DC first, then the cloud. Migrations are additive (R-18), so this order is always safe |
| F4 | Sequences do not replicate | Cloud AuditLog\_id\_seq \= 2, DC \= 1, never called | Yes, at the switch. The first audit write at the DC would collide | Cutover step: setval every sequence on the new primary from the old one's last\_value, or make AuditLog.id a string id |
| F5 | Today's schema does not validate on Postgres | 5 errors: 4 NoAction under relationMode \= "prisma", 1 LongText | No. Fixed by two edits (42 tables then apply cleanly). The kept schema validates as is (A.12) | None at the baseline |
| F6 | The Inception Report v0.2 tells MoCTI "MySQL 8.4 LTS" and "MySQL database replication" | Text in §4.1 of the Inception Report | No, while it is a draft. Costly after MoCTI approves it | Change two sentences before submission (§6.10) |

| \# | Finding against staying on MySQL | Result | Effect |
| :---- | :---- | :---- | :---- |
| M1 | Previews and staging share production's DATABASE\_URL today | Vercel lists DATABASE\_URL with targets preview,production \[Measured\] | Breaks the handbook rule that previews never get a production secret. RDS has no per-PR branches, so the fix is a shared staging database at best |
| M2 | TLS and caching\_sha2\_password with the MariaDB adapter are untested | PR \#25 open and unmerged | A G1 blocker until tested on a real MySQL 8.4 |
| M3 | ADR-0024 says the vendor is still unchosen. The GTID condition rules out PlanetScale | Readiness doc §3.7 step 1 | Narrows MySQL to RDS-class vendors. Not a blocker |

No finding blocks the switch once its fix is in the baseline and the runbook.

### 6.9 Recommendation and reasons

**Move to Postgres: Neon Scale in aws-eu-central-1, PostgreSQL 17 at the DC, during the keep-list cleanup \[Decided, David, 2 Dec 2026, OD-1\]. Size M.**

1. **The switch is cheapest now. The baseline is a reset either way (fresh 0000\_baseline, real foreign keys), and about half of the 29 affected files are rewritten by kept reshapes in the same window. After the baseline lands on MySQL and UAT and learner data build up, a switch adds a data move, a second cutover and a change to a document MoCTI has approved.**

2. **The fork rule protects little. There is no upstream merge and the schema is reset. The kept raw SQL (15 calls in 9 files) is reviewed in the cleanup anyway.**

3. **It fixes a live handbook breach.** Neon branches give every preview and staging its own database with synthetic data (M1).

4. **One database skill across Christex.** Krio Voices and new projects run Postgres. Tooling, reviews and the handbook's database-role rules all assume it.

5. **Cost stays close at the v0.3 load (§6.6).**

What it costs: the cutover runbook gets three rules (F3, F4, lag alerting), and the replication rehearsal (R-29) must prove Neon-to-DC and DC-to-Neon over MoCTI's real network path.

**When not to switch.** The DC is no longer a reason to stay on MySQL 8.4. OD-2 is closed \[Decided, David, 1 Dec 2026\]: no question goes to MoCTI, because David is the liaison and MoCTI's servers are configured to what the project needs, so PostgreSQL 17 at the DC is fine. David decided OD-1 for Postgres on 2 Dec 2026\.

### 6.10 What changes with the switch

| Document | Change |
| :---- | :---- |
| ADR-0005 | Superseded on the engine by ADR-0031 in the Neon PR: PostgreSQL (Neon in the cloud, PostgreSQL 17 at the DC), Prisma with @prisma/adapter-pg, pooled URL for the app, direct URL for migrations. Keep migrations-only, real foreign keys and the orphan check. Add the lower-case email rule. Remove the MariaDB and InnoDB wording |
| ADR-0024 | Superseded on the database by the same new ADR. Database bullet becomes Postgres. Replace option 3 "Move the database to Postgres" with "Stay on MySQL 8.4", rejected, with the reasons in §6.9. Migrations: the Postgres 0000\_baseline replaces 0\_init. Production on Railway is not resolved against a baseline. CI applies the baseline to postgres:17. Redis and image rules unchanged |
| New ADR-0031 | "Postgres on Neon for FoW, a deviation from the fork rule", citing §6 of this spec |
| ADR-0019 | Database row, and the packageManager correction |
| PR \#26 artefacts | Replace the MySQL 0\_init, migration\_lock.toml, the CI mysql:8.4 service, the drift-check URLs and the four mysql:// build ARGs |
| PR \#25 | Close. TLS becomes sslmode=require in the connection string |
| Readiness doc | Done in v0.10: R-12, R-17, and §23 sections 3.1, 3.5, 3.7 and 3.8 are rewritten for Postgres on Neon and PostgreSQL 17 at the DC, including logical replication with the F3 and F4 rules. §1 fixed decisions and the first §4 open item were already marked superseded in v0.8. |
| Inception Report v0.2 | §4.1 "Technology": "on a PostgreSQL database (the same major version in the cloud and at the MoCTI data centre)". §4.1 hosting: "kept up to date from production by PostgreSQL logical replication" |
| FoW Scope and Roadmap | "Already decided" and D18: "Postgres" in place of "MySQL 8" |
| FoW Scope and Roadmap | Stack line and the "Database provider and region" open question |

### 6.11 The MySQL path (not taken: OD-1 picked Postgres on 2 Dec 2026\)

* Stay on MySQL 8.4 LTS through Prisma, as ADR-0005 and ADR-0024 say now.

* Choose Amazon RDS for MySQL 8.4 in eu-central-1, Multi-AZ, after it passes the GTID condition (§23, its section 3.7 step 1).

* Merge PR \#25 after a real MySQL 8.4 TLS test.

* Run the tech lead's production steps on the restored Railway database: prisma migrate diff \--from-url \<prod\> \--to-migrations prisma/migrations \--shadow-database-url \<empty MySQL 8.4\> \--exit-code, then prisma migrate resolve \--applied 0\_init only on exit 0\.

* Give staging its own small RDS instance and leave previews without a database (M1).

* Write the fork-rule ADR that the handbook asks for.

## 7\. Authentication and authorisation

* **Privy is the login** \[Decided, David, 27 and 30 Nov 2026\]. Everyone, learners and staff alike, uses the same email one-time-code sign-in \[Decided, David, 1 Dec 2026, relayed by Delivery Lead; skills scope D21\]. loginMethods is \['email'\]. SMS codes to Sierra Leone are not on Privy's standard plans.

* **No phone or SMS sign-in** (ACC-06, D21, D22). A phone number is never an identifier. It is collected only for SMS reminders, with opt-in (§21.4).

* **Learners without an email.** At cohort enrolment, hub staff (§2) help the learner set up a free email account, and the learner then signs in like everyone else (ACC-06). Hub enrolment has a "has email?" step, and hub CSV import (HUB-02) pre-creates Privy users by email only, each with a CohortMember row.

* **Privy configuration this implies**, on the production app and the test app. In the Privy dashboard, email is the only login method switched on: SMS, external wallets, passkeys, guest accounts and social logins are off. If social linking ships (§1.2), LinkedIn, GitHub and X are switched on for linking only and never offered at sign-in. Embedded Solana wallets are created on opt-in only \[Decided, David, 2 Dec 2026\]. PrivyProvider sets loginMethods: \['email'\] and both createOnLogin options to 'off', and keeps the Solana RPC config in src/components/providers.tsx \[Measured, 6b57b4ac\]. The inherited src/app/api/user/complete-profile/route.ts creates a Privy Solana wallet for every user (line 239\) \[Measured\]. The cleanup moves that call behind the crypto opt-in. Allowed origins list only each environment's own domains. The server fails closed on a Privy user with no verified email.

* **Step-up. Admins and hub staff confirm with a second emailed code (ADR-0006 as amended 28 Nov 2026). No TOTP, no SMS. Agent API keys never reach admin, business or hub routes.**

* **Sessions.** The server verifies the Privy access token on every request with PRIVY\_VERIFICATION\_KEY and loads the role from our database. requireUser, requireAdmin, requireBusinessMember, requireHubStaff(hubId) and requireCourseStaff(courseId) replace the four inherited wrappers. Agent routes keep their API-key check.

* **Users. First sign-in creates a talent user. Business staff act through an approved business (UserSponsors) \[Decided, David, 2 Dec 2026, Q6\]. Hub CSV import pre-creates Privy users by email through Privy's server API.**

* **Linking.** Social accounts link through Privy only. next-auth and the Twitter provider are deleted.

* **Fail closed.** If token verification or the role lookup fails, the request is denied.

* **Environments.** Production uses the Privy production app. Staging and previews use a separate Privy test app, with its own app ID, secret and verification key (§16).

* **Residency.** Privy processes email in the United States. MoCTI's written approval is needed before G1 (Inception Report D-1, ADR-0017).

* **Exit.** Users are keyed by email with privyDid alongside, so a later move to another provider stays possible.

## 8\. Integrations

| Service | Use | Launch | Data sent | Variables (names only) | If it is down |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Privy | Sign-in | Yes | Email, Privy DID | NEXT\_PUBLIC\_PRIVY\_APP\_ID, PRIVY\_APP\_SECRET, PRIVY\_VERIFICATION\_KEY | New sign-ins stop. Valid tokens keep working until expiry |
| Resend | Transactional email until MoCTI's mail server is provisioned (below) | Yes | Recipient email, message body | RESEND\_API\_KEY, REPLY\_TO\_EMAIL | Inline sends fail and are logged. The user action still succeeds (ADR-0022) |
| Cloudinary | Images, CVs, lesson video | Yes | Uploaded files | CLOUDINARY\_CLOUD\_NAME, CLOUDINARY\_API\_KEY, CLOUDINARY\_API\_SECRET | Uploads fail. Cached media keeps serving from the CDN |
| Upstash Redis | Rate limits and locks | Yes, optional | Hashed limiter keys | UPSTASH\_REDIS\_REST\_URL, UPSTASH\_REDIS\_REST\_TOKEN | Limiters answer 503 by default (onUnavailable: deny) |
| Sentry EU | Errors | Yes (R-04) | Stack traces, release, APP\_ENV. No PII | NEXT\_PUBLIC\_SENTRY\_DSN, SENTRY\_DSN, SENTRY\_AUTH\_TOKEN (CI only) | No error reports. App unaffected |
| PostHog EU | Product analytics and in-app surveys | Yes | Pseudonymous user ID and events. No email | NEXT\_PUBLIC\_POSTHOG\_KEY, NEXT\_PUBLIC\_POSTHOG\_HOST | No analytics. App unaffected |
| OpenRouter | AI help for task writing and review | Yes, features per the OD-8 decision | Prompt text only, under a written data rule. No email, phone, NIN or disability data | OPENROUTER\_API\_KEY | AI buttons show an error. Core flows unaffected |
| ipapi | Soft location default | Yes | Client IP | IPAPI\_KEY if a paid plan is used \[Assumption\] | Default to Sierra Leone |
| MoCTI SMS gateway | Learner reminders and alerts (GAP-09, ATT-06). Never sign-in | From W21. Access by W16, testing W17 to W20 | Phone number and template text. No other personal data | SMS\_PROVIDER, MOCTI\_SMS\_BASE\_URL, MOCTI\_SMS\_API\_KEY, MOCTI\_SMS\_SENDER\_ID, MOCTI\_SMS\_RECEIPT\_SECRET (provisional, OD-14) | Messages wait in the queue and expire. Reminders fall back to email (§21.2) |
| Solana RPC, Jupiter, CoinGecko | Crypto rewards, opt-in wallets, token prices | Yes, as an option \[Decided, David, 2 Dec 2026\] | Wallet addresses, transactions | NEXT\_PUBLIC\_RPC\_URL, NEXT\_PUBLIC\_RPC\_WS\_URL, NEXT\_PUBLIC\_PAYMENT\_CLUSTER, JUPITER\_API\_KEY, FEEPAYER\_PRIVATE\_KEY, NEXT\_PUBLIC\_FEEPAYER | Crypto payouts and prices pause. Other pay is unaffected |
| NCRA | NIN verification | No, after launch | NIN | NATIONAL\_ID\_HMAC\_KEY plus NCRA credentials | Profile stays unverified |

Removed and kept unset everywhere: Sumsub, Airtable, Google Sheets and Drive sync, Earncognito, ZeroBounce, Google Analytics, Axiom, the Twitter OAuth app, and IS\_EARN\_BASE, PRATIK\_EMAIL, IS\_LOCAL \[Decided\]. The keep-list cleanup removes their code, with no stopgap for Earncognito or Airtable \[Decided, David, 2 Dec 2026\]. Earncognito's callers (business verification, spam disputes, listing reports, and announce and unpublish) write replacement rows to our database in cleanup PR 5\. The in-app admin queues (F-21, F-29, F-39) are a deliverable before G1 (R1), not part of PR 5\. R-23 checks that their variables are absent from production.

Own-channel posting. New listings are posted to FoW's own X account and Telegram channel \[Decided, David, 2 Dec 2026\]. This needs FoW's X API credentials and a Telegram bot token for the FoW channel, held like every other secret (§16). It replaces the Superteam channels. Superteam's Telegram alert bot for users goes \[Decided, David, 2 Dec 2026, Q10\].

Payouts and payment records. Paying winners stays as built for crypto. Recording payments (F-50) is in launch scope \[Decided, David, 2 Dec 2026\]. When a business marks a winner paid, the payment is stored in a new Payment table linked to Submission. The table is added in R1 by the additive migration R1-DB-01, not in the PR 7 baseline (CTO ruling, 8 Dec 2026). In R0, payment details stay on the Submission fields. Fields: amount, currency, method (fiat or crypto), external reference or transaction hash, recorded-by, recorded-at, and status. Payment.recordedBy is the business member or admin who records it, with the role stored. Business members can record only payments on their own business's submissions. A crypto payout row is written only after on-chain confirmation, with the transaction hash. Admin corrections are append-only correction rows that point at the row they correct, and they are audit-logged; existing rows are never edited in place. isPaid is derived from the Payment rows or kept in sync with them. paymentDetails folds into the Payment row, and paymentSynced is kept until R1-DB-01. The shape is recorded in ADR-0030. This replaces the Airtable copy, and Airtable is removed. Paid tasks are open to everyone on the job board, cohort members included \[Decided, David, 2 Dec 2026, Q2\].

**Email provider** \[Decided, David, 1 Dec 2026\]. Resend stays until MoCTI provisions its mail server, then email moves to it. All email goes through one EmailProvider interface, send({ to, template, locale, params, idempotencyKey }), with a resend adapter now and an smtp adapter for MoCTI's server later, chosen by EMAIL\_PROVIDER. Templates, the outbound queue (§21.2) and logging sit above the interface, so the move is a new adapter, new secrets and the mail domain's DNS records (SPF, DKIM, DMARC), with no change to product code.

## 9\. Hosting and environments

* **Cloud first, in Frankfurt** \[Decided, David, 30 Nov 2026\]. Vercel fra1 for the app. Neon aws-eu-central-1 for the database \[Decided, David, 2 Dec 2026, OD-1\]. Upstash, Sentry and PostHog in their EU regions. The reasons: no Sierra Leone residency rule applies, Freetown traffic reaches Europe over the ACE cable, and Neon has no African region.

* **Christex pays** for the cloud until handover. MoCTI takes over the hot-standby cost at handover, agreed in writing \[Decided, David, 1 Dec 2026\].

* **Workers after launch run on Cloud Run europe-west1, scale to zero by default. An always-on worker needs a reason in an ADR. Cloud Run is not used for content packs at launch. The pack-build job is a scheduled GitHub Actions workflow (ADR-0033).**

![Environments and branches][image3]

| Environment | Built from | APP\_ENV | Database | Keys | Data |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Development | A developer's machine | development | Own Neon branch | Development keys from the CTO through 1Password | Synthetic |
| Test | CI | test | Empty postgres:17 service | None or fakes | Synthetic |
| Preview | Every PR branch | preview | Neon branch per PR, created by the Vercel integration, deleted with the PR | Preview set: Privy test app, Resend test key, Cloudinary \-dev folders, preview Upstash store fow-preview-ratelimit | Synthetic only |
| Staging | develop only, as a Vercel custom environment staging | staging | Neon branch staging | Staging set, never shared with production | Synthetic only |
| Production | Tag vX.Y.Z on main | production | Neon main branch | Production set | Real |
| DC staging | Release image by digest | staging | DC Postgres staging | DC staging set | Production-sized copy for the W31 rehearsal only |
| DC production | Release image by digest | production | DC Postgres 17 | MoCTI-held set after handover | Real |

Rules:

* Previews and staging never get a production secret \[handbook v1.3\]. Today Preview shares DATABASE\_URL, the three Privy variables, the three Cloudinary variables and both RPC URLs with Production \[Measured\]. §16 fixes this.

* Each environment runs its own next build, because APP\_ENV and NEXT\_PUBLIC\_\* are baked in (ADR-0021).

* Only production allows indexing. Other environments send X-Robots-Tag: noindex (ADR-0021).

* The Vercel project [internal planning detail removed] is the only FoW project. The project [internal planning detail removed] is paused and is not used. Its keys are revoked (§16.5).

* There is no custom domain yet. [internal planning detail removed] is attached to the branch redesign \[Measured\]. The production domain comes from MoCTI (OD-5). The March UAT runs on production, using synthetic test accounts tagged at creation; their domain data is purged after UAT, and their audit rows are kept, flagged as synthetic and excluded from reports. MoCTI UAT scripts cover the learning journeys plus the job journeys J3 to J7, J13, J17 and J29. Crypto, referrals, credits and agents are out of the scripts \[Decided, David, 2 Dec 2026, C5\]. Staging remains the rehearsal environment.

## 10\. Security

The readiness criteria R-01 to R-30 are the gate list. This section adds the rules they assume.

* **Headers.** ADR-0023 sends HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options and a CSP from both Vercel and the standalone server (R-20). The CSP names only live third parties: Privy, Cloudinary, Sentry EU, PostHog EU.

* **Rate limits.** Keyed on the real client IP (R-21). The forged-header test passed on staging on 1 Dec 2026: 180 requests, all keyed to the two real egress IPs, none to forged values \[Measured by the tech lead\]. Off Vercel, TRUSTED\_PROXY\_IPS names the reverse proxy (ADR-0022 as amended by PR \#24).

* **Secrets.** Platform secret stores only (Vercel sensitive variables, GitHub Actions secrets, /etc/sldtp/app.env at mode 0600 at the DC). Shared through 1Password only. A secrets inventory (R-23) lists each secret's owner, account owner and last rotation.

* **Database.** TLS required. The app role holds only grants and cannot log in. A post-migrate step creates the login role. AuditLog grants INSERT and SELECT only.

* **Personal data.** No PII in logs (R-08). disabilityWgss only through the InclusionReport view. National ID only as a keyed HMAC. Previews and staging hold synthetic data only.

* **AI.** Prompts to OpenRouter carry task text only. No email, phone, NIN, gender or disability data. OpenRouter is set to providers that do not train on or retain prompts \[Decided, CTO recommendation, accepted by David 2 Dec 2026, OD-8\].

* Fee-payer key. FEEPAYER\_PRIVATE\_KEY signs Solana fee payments in the kept route src/app/api/wallet/create-signed-transaction. It is a production-only sensitive variable, never set in staging or previews, and is listed in the secrets inventory with an owner and a rotation date (R-23). The account holds only enough SOL for about a week of fees.

* Agent API keys. Hashed at rest, rate-limited per key, revocable, and limited to the agent routes (§2).

* **Dependencies.** Lockfile installs, Dependabot, and the CI audit job with no unwaived high or critical advisories (R-25). Weekly upstream triage ports security fixes into kept files (ADR-0008).

* **Rotation.** Every inherited key is rotated before G1, and every key again at handover (R-24). §16 lists them.

* **Sub-processors. Privy, Resend, Cloudinary, Sentry, PostHog, OpenRouter, the database vendor, Upstash, Vercel, the Solana RPC provider, Jupiter and CoinGecko need MoCTI's written agreement (R-30, OD-6). §23 lists fewer. This list replaces it.**

## 11\. Observability

* **Logs.** One JSON object per line on stdout, with time, level, msg, requestId, route and status (R-06). Request IDs come from X-Request-ID or are created, and are echoed in the response (R-07). No client IPs in app logs (R-08). The tech lead's logging PR removes the IP from the rate-limit logs.

* **Errors.** Sentry EU (de.sentry.io), sendDefaultPii: false, release SHA and APP\_ENV on every event (R-04). Alerts on a new error type and on an agreed error rate (R-05).

* **Uptime.** An external check polls /healthz every minute. Two failures alert the tech lead and the CTO (R-02). At G2, separate checks cover the DC and the cloud standby (R-03).

* **Replication.** If FoW is on Postgres, alert when DC replication lag passes 5 minutes or the slot goes inactive. Neon removes an inactive slot after about 40 hours, so the alert must fire well before that.

* **Analytics.** PostHog EU. The launch metrics are sign-ups, verified users, opportunities posted, applications, hires, enrolments, completions and certificates, split by gender and disability where consent allows.

* **Retention.** 30 days for application logs in the cloud and at the DC (R-09).

## 12\. CI/CD and the branching model

**Branches** follow the handbook \[Decided org-wide, 30 Nov 2026\]:

* main is production. It changes only through a release PR from release/x.y or a hotfix PR. The CI head-branch gate allows only those heads (ADR-0047). Only David merges into main.

* develop is the next release and deploys to staging. The tech lead merges into it. ci.yml triggers on pull requests and on pushes to main, develop, and release/**.

* Work branches use feat/, fix/, chore/ and docs/, start from develop, and squash-merge into it.

* The tech lead tags vX.Y.Z-rc.N on develop, cuts release/x.y at that tag, and opens the release PR from release/x.y into main. The CTO signs off the rc against this spec. Production deploys from the vX.Y.Z tag. A hotfix/* branch starts from the production tag, merges into main, and is merged back into develop. The diagram is in [docs/architecture/deployment.md](architecture/deployment.md).

**CI** runs in GitHub Actions only. Today ci.yml has three jobs: check (install, lint, typecheck, tests, migrations to an empty database, drift check), audit, and image (builds the app and migrate Docker targets, push: false). Changes:

1. Add one required check named ci that depends on every gate (handbook).

2. Switch the lint step to Biome and add the format check.

3. Replace the mysql:8.4 service with postgres:17 in the Neon PR (OD-1), and run the kept job-board journeys against it.

4. Replace the strip checker with the removal-list check after the cleanup PR (ADR-0007 as amended).

5. From G2: push the image by digest to a registry and scan it (R-26).

6. Add the end-to-end suite for the key learning journeys (J14–J16 in the FoW Scope and Roadmap; J1–J13 are the cleanup journeys) when the QA lead delivers it.

**Deploys.** Vercel builds previews and staging automatically. Production deploys from the release tag. Rollback on Vercel promotes the previous production deployment. At the DC, redeploy the previous image digest. Neither needs a down-migration (R-15).

## 13\. Licence

* FoW is a fork of AGPL-3.0 code and stays AGPL-3.0 (ADR-0008, handbook "Licences").

* Keep the verbatim LICENSE. New files carry an SPDX header. The footer links to the source of the running tag.

* The public repo meets the AGPL network-use clause. MoCTI receives the full source at handover, with the right to run and modify it.

* GPL and AGPL dependencies need no approval in this app. SSPL, BSL, ELv2, Commons Clause, proprietary and unlicensed packages need the CTO's approval.

* Hosted services (Privy, Resend, Cloudinary, Sentry, PostHog, OpenRouter) are services, not dependencies. They do not change the licence. They do need MoCTI's third-party approval (GCC 27.2).

## 14\. Performance targets

| Target | Value | How it is checked |
| :---- | :---- | :---- |
| Concurrent users | 300 doing mixed activities, as the SRD requires. A headroom test at 3,000 before national rollout \[Decided, CTO recommendation, accepted by David 2 Dec 2026\] | k6 load test in A19 (W8 to W9) against staging with production-sized synthetic data. The 300-user test is an R1/G1 gate |
| Server response | p95 under 500 ms for API routes and under 800 ms TTFB for pages, measured at the origin \[Decided, CTO recommendation, accepted by David 2 Dec 2026\] | Vercel and Sentry performance data |
| Page load | LCP under 2.5 s on a mid-range Android phone on a "Slow 4G" profile, for the learner journeys \[Decided, CTO recommendation, accepted by David 2 Dec 2026\] | Lighthouse in CI on the key pages |
| JavaScript budget | Under 200 KB gzipped eager (non-deferred) JavaScript per route, and under 500 KB gzipped total JavaScript per route. "First load" means the eager JavaScript only. \[Decided, CTO, 3 Dec 2026, D1 in the R0 exit bar; earlier 200 KB first-load budget accepted by David 2 Dec 2026\] | Next.js build output check in CI |
| Lesson video | Adaptive streaming with a 360p rendition or lower for slow links | Cloudinary streaming profile |
| Availability | 99.5% a month in the cloud \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. MoCTI sets the DC target | Uptime check history |
| Recovery | RPO 15 minutes, RTO 2 hours for a failover from the DC to the cloud standby \[Decided, CTO recommendation, accepted by David 2 Dec 2026; still to be put to MoCTI, OD-3\] | Cutover rehearsal R-29 |
| Database | p95 query under 50 ms. Connections through the Neon pooler | Neon metrics, Prisma query logs in staging |
| Accessibility | WCAG 2.1 AA on the key journeys | axe in CI plus a manual assistive-technology pass before UAT |

J26 low-bandwidth budget \[Decided, CTO, 2 Dec 2026, change request 1\]. At 400 kbps and 300 ms latency: first view of home, Learn and Jobs within 5 s; critical bytes at most 220 KB compressed, with the JavaScript budget above (under 200 KB gzipped eager JavaScript per route, and under 500 KB gzipped total JavaScript per route). A data-light setting (no autoplay, compressed images) extends the section 19 data-saver behaviour site-wide. Checked in CI and in the J26 UAT script.

Sizing for about 500,000 users \[Assumption\]: 10% daily active, peak 100 to 200 requests per second, 10 to 20 GB of data in year one. Recheck after a month of production traffic and before MoCTI orders hardware.

## 15\. Data-centre handover

![Cloud to DC handover][image4]

§23, its section 3, is the detailed self-hosted target as written on 1 Dec 2026 (the as-built MySQL path). This section is the summary and the changes that apply now that OD-1 picked Postgres.

**Layout at the DC.** Two hosts. The app host runs Nginx and one app container (Docker Compose, restart: unless-stopped), plus optional Redis 7 with serverless-redis-http. The database host runs PostgreSQL 17 on a private network. No local file storage: uploads stay on Cloudinary. Email stays on Resend.

**Timeline** (contract weeks):

| When | Step |
| :---- | :---- |
| By W28 | MoCTI provides servers, network access and the replication path (IP allowlist or VPN) |
| W29 | Confirm the replication path end to end. Connectivity check R-28 |
| W30 | Seed the DC from a consistent dump of the cloud database. Start replication. Watch lag reach 0 |
| W31 | Full rehearsal on DC staging (R-29): replication, switch, smoke test, rollback to the cloud, all timed |
| 48 h before the switch | Lower the DNS TTL to 60 seconds |
| W31 to W33 | The switch, after the last cohort ends in W30 |
| W34 | DC acceptance (G2) |

**Switch on Postgres (replaces §23, its section 3.7 step 6):**

1. Put the Vercel deployment into maintenance mode.

2. Revoke write access on Neon (ALTER DATABASE ... SET default\_transaction\_read\_only \= on, and end open sessions).

3. Wait until the DC subscription has applied everything. Compare row counts on every table and the newest AuditLog.at.

4. Sync every sequence on the DC to the cloud's last\_value (F4).

5. Drop the subscription on the DC. The DC is now writable.

6. Run prisma migrate deploy from the migrate image. Expect no pending migrations.

7. Start the DC app. Run the smoke test (R-27) through a hosts-file override.

8. Point DNS at the DC.

9. Create a publication on the DC and a subscription on Neon. The cloud is now the hot standby. Keep Vercel in maintenance mode while Neon is a subscriber.

**Rules for the whole replication period:**

* Apply every migration to the subscriber first, then the publisher (F3).

* Alert on lag and on an inactive slot (§11). If a slot is lost, reseed.

* Rollback to the cloud follows §23, its section 3.8, with the same sequence sync step.

**Handover pack.** Runbooks for deploy, rollback, backup and restore, cutover and failover. Administrator and user manuals. The secrets inventory with every key rotated to MoCTI-held values (R-24). The account transfer or replacement plan (OD-4). Two MoCTI IT staff shadow from W9 and take part in the cutover.

## 16\. Accounts and keys provisioning plan

Every FoW account is new and Christex-owned, under [internal planning detail removed] \[Decided, David\]. Each account gets two-factor sign-in and a second Christex admin for break-glass access. Every credential lives in a 1Password vault [internal planning detail removed] and in the platform secret store, nowhere else.

### 16.1 Rules

1. **One key per environment.** Production, staging, preview and development never share a secret (handbook v1.3). Where a service has no per-environment keys, create a separate project, app or account.

2. **Least privilege.** Sending-only email keys, signed upload presets, database roles without login, scoped API tokens.

3. **EU first.** Pick the EU region wherever the service offers one.

4. **Spend caps.** Set a budget alert on every paid account, and a hard cap where the service allows it (OpenRouter, Neon, Upstash).

5. **Sensitive variables.** Every secret on Vercel is a sensitive variable, so nobody can read it back.

6. **No values in docs.** This spec, the inventory and PRs carry variable names only.

### 16.2 Accounts

| Service | Account and plan | Region | Per-environment setup | Notes |
| :---- | :---- | :---- | :---- | :---- |
| Database (OD-1) | Neon, Christex organisation, project [internal planning detail removed], Scale plan | aws-eu-central-1 | Branch main for production. Branch staging. One branch per PR through the Vercel integration. One branch per developer. Roles fow\_app (no login, grants only), a login role per environment, fow\_migrate | Turn on logical replication in W29, in a maintenance window: it is permanent and restarts computes. |
| Privy | Christex Privy organisation | US (Privy has no EU option) | App FoW for production. App FoW Test for staging, preview and development. Email login only. Allowed origins listed per app | New app IDs mean new Privy DIDs. No pilot accounts carry over (FND-01), so there is nothing to map (§17, K1) |
| Resend | Christex Resend account | eu-west-1 sending region | Production key: sending-only, restricted to the production mail domain. Staging key restricted to a staging subdomain. Preview: no key, once the tech lead's lazy-client PR merges. Until then the placeholder re\_preview\_disabled stays | Verify the domain with SPF, DKIM and DMARC before G1 |
| Cloudinary | Christex Cloudinary account | EU data region if the plan allows (OD-7) | Two product environments: production, and non-production for staging, preview and development. Signed upload presets only | No pilot media is copied (FND-01, §6.4) |
| Upstash | Christex Upstash account, linked through the Vercel Marketplace | eu-central-1 (Frankfurt) | fow-prod-ratelimit (pay as you go) for production. fow-staging-ratelimit for staging. fow-preview-ratelimit (free, created 1 Dec 2026\) for previews only | Queue Redis (REDIS\_URL, AGENT\_REDIS\_URL) comes after launch, with the Cloud Run workers |
| Sentry | Christex organisation on de.sentry.io | EU | Projects fow (production) and fow-nonprod (staging and preview), each with its own DSN. SENTRY\_AUTH\_TOKEN in GitHub Actions only, for source maps | Turn off default PII. Set scrubbing rules (R-04) |
| PostHog | Christex organisation on eu.posthog.com | EU | Projects FoW production and FoW non-production, each with its own key | Host https\://eu.i.posthog.com. Autocapture off on admin pages |
| OpenRouter | Christex organisation | n/a | Production key with a monthly credit limit. Staging key with a small limit. No key in previews | Provider settings: no training, no prompt retention (OD-8) |
| Solana RPC, Jupiter, CoinGecko | Christex accounts, needed at launch \[Decided, David, 2 Dec 2026\] | EU endpoint where offered | Devnet keys for non-production. Mainnet keys for production only | FEEPAYER\_PRIVATE\_KEY is a production-only sensitive variable while the app signs (§10). It moves to Google Secret Manager with the Cloud Run worker and to the DC secret store at handover. Listed in the secrets inventory (R-23) |
| Domain | MoCTI's name, by W8 (Inception Report). Interim: a Christex-registered name (OD-5) | n/a | Production hostname, staging hostname, mail subdomains | DNSSEC and CAA records. Transfer or delegate at handover |
| Vercel | Existing Christex team, project [internal planning detail removed] | fra1 | Production, custom environment staging (from develop), Preview. Neon integration on. Deployment Protection on previews | Remove the [internal planning detail removed] binding to the branch redesign |
| GitHub | christex-foundation/future-of-work | n/a | Actions secrets for CI only | Secret scanning with push protection, Dependabot |

### 16.3 Variables per environment

"New" means a fresh value from the Christex account in §16.2. "Unset" means the variable is absent.

| Variable | Production | Staging | Preview | Development |
| :---- | :---- | :---- | :---- | :---- |
| APP\_ENV | production | staging | preview | development |
| NEXT\_PUBLIC\_SITE\_URL | Production URL | Staging URL | Vercel preview URL | http\://localhost:3000 |
| DATABASE\_URL | Neon main, pooled | Neon staging, pooled | Neon PR branch, pooled | Developer branch |
| DATABASE\_URL\_UNPOOLED | Neon main, direct (migrations) | Neon staging, direct | Neon PR branch, direct | Developer branch |
| NEXT\_PUBLIC\_PRIVY\_APP\_ID, PRIVY\_APP\_SECRET, PRIVY\_VERIFICATION\_KEY | App FoW | App FoW Test | App FoW Test (preview client, separate secret where Privy allows) | App FoW Test, development secret |
| RESEND\_API\_KEY | Production key | Staging key | Unset after the lazy-client PR | Unset |
| REPLY\_TO\_EMAIL | Production support address | Staging address | Unset | Unset |
| CLOUDINARY\_CLOUD\_NAME, CLOUDINARY\_API\_KEY, CLOUDINARY\_API\_SECRET | Production environment | Non-production, staging key | Non-production, preview key | Non-production, development key |
| UPSTASH\_REDIS\_REST\_URL, UPSTASH\_REDIS\_REST\_TOKEN | fow-prod-ratelimit | fow-staging-ratelimit | fow-preview-ratelimit | Unset (in-memory) |
| NEXT\_PUBLIC\_SENTRY\_DSN, SENTRY\_DSN | fow | fow-nonprod | fow-nonprod | Unset |
| NEXT\_PUBLIC\_POSTHOG\_KEY, NEXT\_PUBLIC\_POSTHOG\_HOST | Production project | Non-production project | Unset | Unset |
| OPENROUTER\_API\_KEY | Production key | Staging key | Unset | Developer's own capped key |
| TRUSTED\_PROXY\_IPS | Unset on Vercel. Nginx address at the DC | Unset | Unset | Unset |
| REDIS\_URL, AGENT\_REDIS\_URL | Unset until the post-launch queue | Unset | Unset | Unset |
| Solana, Jupiter, CoinGecko and fee-payer variables | Mainnet keys and FEEPAYER\_PRIVATE\_KEY | Devnet keys, no fee-payer key | Devnet RPC only | Devnet RPC only |

### 16.4 Order of work

1. **Interim restore (now).** David invites [internal planning detail removed] to the Railway workspace. Dump the database, encrypt it, and store it in an EU bucket. Rotate the Railway password and set the new DATABASE\_URL on Production only. Remove DATABASE\_URL from Preview, so staging and previews lose database features until their Neon branches exist.

2. **Vault and domain.** Create the [internal planning detail removed] 1Password vault. Settle the interim domain (OD-5) and its DNS host.

3. **Sentry EU and PostHog EU.** No dependencies. They unblock R-04 and the logging PR.

4. **Privy.** Create FoW and FoW Test. Allowed origins: the Vercel URLs now, the domain later.

5. **Resend.** Verify the mail domain (needs step 2). Create the production and staging keys.

6. **Cloudinary.** Create both product environments and the signed presets.

7. **Upstash.** Create fow-prod-ratelimit and fow-staging-ratelimit in Frankfurt.

8. **OpenRouter.** Create the organisation, keys and credit limits, under the OD-8 data rule now decided.

9. **Neon, in the Neon PR (OD-1 decided). Create project [internal planning detail removed],** connect the Vercel integration, and create staging and per-PR branches with synthetic seed data. Production starts empty at the baseline release. No pilot data is copied (§6.4, FND-01).

10. **Vercel.** develop deploys to the staging custom environment. Set every variable from §16.3 as sensitive. Redeploy staging, then the previews. Switch production at a tagged release, with the smoke test (R-27) straight after.

11. **Rotate and revoke** the old keys in §16.5. Revoke each one only after its replacement is live and the smoke test passes.

12. **Before G1. Solana RPC, Jupiter and CoinGecko accounts, the production fee-payer key (§10), devnet keys for staging, and FoW's own X and Telegram channel credentials.**

13. **Handover.** Rotate every key again to MoCTI-held values, or transfer the accounts (OD-4, R-24).

### 16.5 Old keys to rotate or revoke

These names come from the Vercel project [internal planning detail removed] on 1 Dec 2026: 22 entries, 16 names \[Measured\]. Values were not read.

| Name | Environments | Action |
| :---- | :---- | :---- |
| DATABASE\_URL | Preview, Production | Rotate the Railway password after the restore. Remove from Preview now. Replace with Neon at the baseline. Delete the Railway database after the archive's retention date |
| NEXT\_PUBLIC\_PRIVY\_APP\_ID, PRIVY\_APP\_SECRET, PRIVY\_VERIFICATION\_KEY | Preview, Production | Replace with the new Christex apps. Revoke the old app secret, then retire the old app |
| CLOUDINARY\_CLOUD\_NAME, CLOUDINARY\_API\_KEY, CLOUDINARY\_API\_SECRET | Preview, Production | Copy the kept media, replace, then revoke the old API key |
| RESEND\_API\_KEY | Production (real key). Preview (placeholder) | Replace and revoke the production key. Delete the preview placeholder after the lazy-client PR |
| UPSTASH\_REDIS\_REST\_URL, UPSTASH\_REDIS\_REST\_TOKEN | Production (old account). Preview (fow-preview-ratelimit, Christex-owned since 1 Dec 2026\) | Replace production with fow-prod-ratelimit and revoke the old token. Keep the preview store |
| REDIS\_URL, AGENT\_REDIS\_URL | Production | Remove. Revoke at the old Redis provider. New queue Redis comes after launch |
| NEXT\_PUBLIC\_RPC\_URL, NEXT\_PUBLIC\_RPC\_WS\_URL | Preview, Production | Replace with the new Christex RPC account, then revoke the old provider key in the URL |
| JUPITER\_API\_KEY | Removed from every environment on 1 Dec 2026 | Revoke at Jupiter. Removing the variable did not kill the key |
| APP\_ENV, NEXT\_PUBLIC\_SITE\_URL | All | Not secrets. Set per environment |

**[internal planning detail removed].** The project is paused and not used. It exposed the Railway credentials. Revoke every key it held at the issuer. Deleting the project needs David's approval.

Also audit the GitHub Actions secrets and any Railway service variables for the same keys, and add them to this list.

### 16.6 Accounts batch for David to approve

This table is the batch of launch accounts and keys for David to approve. Items needed before G1 are marked needed for R1. Approximate monthly costs are given where this spec already has them; others are usage-based or not yet priced. After G1, Cloud Run workers and queue Redis, NCRA, the MoCTI SMS gateway and MoCTI's mail server follow the timelines already in this spec.

| Account or key | Purpose | Owner | Approx. monthly cost | When needed |
| :---- | :---- | :---- | :---- | :---- |
| Neon Scale (project [internal planning detail removed], aws-eu-central-1) | Production, staging and preview databases | CTO | [internal planning detail removed] (§6.6) | needed for R1 |
| Privy (FoW and FoW Test apps) | Sign-in | CTO | usage-based; no EU region | needed for R1 |
| Resend | Transactional email until MoCTI's mail server is provisioned | CTO | usage-based | needed for R1 |
| Cloudinary | Images, CVs and lesson video | CTO | plan price pending OD-7 | needed for R1 |
| Upstash Redis (Frankfurt) | Rate limits | CTO | pay as you go; small at launch | needed for R1 |
| Sentry EU | Error reporting | CTO | usage-based, EU | needed for R1 |
| PostHog EU | Product analytics and surveys | CTO | usage-based, EU | needed for R1 |
| OpenRouter | AI task-writing and review help (OD-8) | CTO | hard monthly credit cap (OD-8) | needed for R1 |
| Solana RPC, Jupiter, CoinGecko and the production fee-payer key | Crypto at launch, as an option | CTO | provider plans, plus a SOL float for about a week of fees (not a subscription) | needed for R1 |
| Vercel (existing Christex team, project [internal planning detail removed]) | App hosting in fra1 | CTO | existing team plan | needed for R1 |
| GitHub (christex-foundation/future-of-work) | Repo, CI and the scheduled pack-build job | CTO | GitHub Free plan | needed for R1 |
| Google Cloud project, GCS bucket (europe-west1) and Artifact Registry (europe-west1) | Pack storage and the hub image registry | CTO | storage and egress; small at 1,500 learners | needed for R1 |
| Cloudflare DNS | Production, staging and pack-domain DNS, and the DNS-01 API for hub certificates | CTO | typically the free DNS plan | needed for R1 |
| Content-signing key | Signs packs and manifests | CTO (custody; secret in a protected GitHub Actions release environment; offline backup held by the CTO) | none | needed for R1 |
| Domain (interim Christex name; MoCTI name at go-live) | Production and pack hostnames (OD-5) | David to confirm the names; MoCTI contact through David | registrar fee, small | needed for R1 |
| 1Password vault [internal planning detail removed] | Sharing secrets | CTO | existing | needed for R1 |
| FoW X and Telegram channel credentials | Own-channel posting of new listings | CTO | none / existing | needed for R1 |
| ipapi | Soft location default | CTO | free, or a paid key if used | needed for R1 |

## 17\. Risks

| \# | Risk | Mitigation |
| :---- | :---- | :---- |
| K1 | New Privy apps give pilot users new DIDs, so old accounts do not match | Closed. No pilot accounts carry over (FND-01), so every user signs up fresh |
| K2 | The MoCTI network path for replication is late or unstable | Confirm by W29 (R-28). Lag and slot alerts. Reseed procedure tested in the W31 rehearsal |
| K3 | The Inception Report goes out saying MySQL after David picks Postgres, or the reverse | OD-1 is settled (Postgres). Change the two sentences in §6.10 before submission |
| K4 | Neon removes the DC replication slot after about 40 hours of outage | Alert well before 40 hours. Reseed from a dump |
| K5 | Pilot data is imported without a lawful basis | Closed. No pilot data is imported (§6.4, FND-01, OD-10 closed) |
| K6 | Key rotation breaks the live site | One environment at a time. Revoke only after the smoke test passes |
| K7 | Cost grows faster than the user count | Spend alerts on Neon, Vercel, Upstash and OpenRouter. Monthly review against §6.6 |
| K8 | MoCTI has no Postgres operators | OD-2 closed: MoCTI's servers are configured to what the project needs, with David as liaison \[Decided, David, 1 Dec 2026\]. Postgres runbooks in the handover pack. Shadowing from W9 |
| K9 | Offline lands in the same window as the rest of the learning build. The Scope and Roadmap marks OFL-01 to OFL-06 Must for the March UAT, and the critical path runs through the download manager (OFL-02c) | Start the server slices (OFL-02b, OFL-03b, OFL-05b) and OFL-02a at once. Staff up to the five offline lanes in §20.4. More than five people does not shorten the path |
| K10 | The production hostname changes after learners download (interim domain to MoCTI's, or a new host at the DC). Downloads and unsynced progress stay on the old origin | Final production domain before the first learner download (OD-5). DC cutover by DNS on the same hostname (§15, §19.2). If a change is forced, keep the old host serving until outboxes drain |
| K11 | The browser evicts data under storage pressure, or Safari after seven days without use, and takes unsynced progress with it | persist(), flush whenever online, install to home screen, learner guidance (§19.4). outbox\_synced analytics show the age of queued events |
| K12 | Low-end phones run out of storage, and data costs put learners off downloading | Data saver and audio-only options, sizes shown before download, short lessons, 2 GB default cap (§19.3, §19.4) |
| K13 | Online-only assessments on poor connections cause expired attempts and complaints | Grace period, answers kept in page memory, hub staff void with audit, summatives taken at hubs with a working connection (§19.6) |
| K14 | Privy's web SDK, Cloudinary CORS or Playwright offline emulation behave differently from the design | The spike (OFL-00) checks all three first. The offline shell never waits for Privy (§19.7) |
| K15 | Repo docs (ADR-0011, data-flow, data-model-final, yagni-cuts) still say quiz attempts are queued offline and scored at sync, and certificates are issued at sync, so engineers build the old design | The tech lead amends them in the OFL-05b PR, before client sync work merges (§19) |
| K16 | The SRD asks for offline quiz attempts (§3.7). Online-only assessments meet it only through practice quizzes, which never count | Put the difference to MoCTI in the W4 Design Report (OD-12) |
| K17 | MoCTI's gateway access arrives after W16, or its API differs from what was assumed | Provider interface and fake adapter from the start, email covers reminders, David holds the gateway points as liaison (OD-14). W17 to W20 is the buffer (§21.7) |
| K18 | The gateway accepts calls only from fixed IP addresses. Vercel functions have no fixed outbound address by default | David confirms this as liaison (OD-14). If needed, Vercel's static IP option for production or a small relay at a fixed address. At the DC the app calls from MoCTI's network |
| K19 | Closed for launch. Krio spelling with ɛ and ɔ would force Unicode SMS (70 characters a part instead of 160), but SMS templates are English-only at launch \[Decided, David, 30 Nov 2026, relayed by Delivery Lead\]. Reopens if Krio is added after the early cohorts | None needed at launch. The template test still fails any message that is not GSM-7 or needs more than two parts. If Krio is added later, agree a GSM-7-safe spelling with the content team first (§21.5) |
| K20 | Shared or changed phones send reminders to the wrong person | No sensitive data in messages, opt-out, a new number clears the opt-in, audit rows on changes (§21.4) |
| K21 | Setting up many free email accounts at a hub from one network can trigger the email provider's phone checks or limits (ACC-06) | Trainer guidance names more than one provider, spreads setups across sessions and lets learners keep an existing account. Try it at one hub before enrolment |
| K22 | Learner phones reject the hub pack origin (no trusted certificate, split-horizon DNS wrong, or a design that uses http, a .local name, or a custom CA), so hub downloads fail. | Per-hub public-CA certificates via DNS-01, no custom CA on phones, cloud fallback always available, checked in HUB-CS-05 and the OFL-00 spike where it overlaps (§22.3). |
| K23 | A hub box is stolen or tampered with, or a shared device credential is copied. | No learner personal data on the box, signed packs only, revoke the credential, kill switch, per-hub certificates, disk encryption where the hardware allows. Physical locks and inventory are an operations dependency (§22.5). |
| K24 | Hardware, power, or site LAN and DNS are not ready at a hub before W21. | The PWA keeps the cloud download path as the default fallback. Software is Must before W21 and is proven on a reference box. Rollout follows site readiness; a missing box does not block learning (§22.6). |
| K25 | The fee-payer key leaks or is drained. Crypto payouts stop and Christex loses the SOL balance | Production-only sensitive variable, never in staging or previews. Small balance topped up weekly. Named owner and rotation date in the secrets inventory (R-23). Alert on balance drops |
| K26 | AI agents or new accounts flood listings with low-quality submissions or spam posts | Submission credits for agents as for people, rate limits per API key, agent work labelled, admin approval of new businesses, the report queue, and key revocation |
| K27 | Kept Earn code was written with no foreign keys in the database. Real keys in the fresh baseline make some kept deletes fail or cascade wrongly | Set onDelete per relation in the baseline. Test every kept delete path (listing, business, submission, comment, user) in CI before the baseline reaches a shared database |
| K28 | Email logs grow faster than the rest of the data and push storage and DC disk past the sizing in §6.6 | 90-day retention on emailLogs and ResendLogs, a storage alert, and the DC disk raised to about 400 GB (§18.2) |

## 18\. Decisions

### 18.1 Decided

| \# | Decision | By | Where |
| :---- | :---- | :---- | :---- |
| 1 | The Next.js fork is the whole platform. No Moodle | David, 27 Nov 2026 | §1, ADR-0003 |
| 2 | No upstream merge. Weekly triage and cherry-picks | David, 27 Nov 2026 | §1.4, ADR-0008 |
| 3 | Privy stays for auth, email only, emailed-code step-up for staff | David, 27 to 30 Nov 2026 | §7 |
| 4 | OpenRouter stays for AI. ipapi stays as a soft location check. PostHog EU is the one analytics tool | David, 30 Nov 2026 | §8 |
| 5 | Admin is in-app. No Airtable or Sheets. Earncognito and X-only linking removed | David, 30 Nov 2026 | §1.4, §8 |
| 6 | NIN via NCRA and Redis workers come after launch. Crypto payments are in at launch as an option (changed by David on 2 Dec 2026, row 24\) | David, 30 Nov 2026 | §1.3 |
| 7 | The learning layer is a skills module built in the fork | CTO, D16 | §1.1 |
| 8 | Cloud first in Frankfurt, live DC replica, cutover W31 to W33, acceptance W34, cloud kept as hot standby | David, 30 Nov and 1 Dec 2026 | §9, §15 |
| 9 | Christex pays for the cloud until handover | David, 1 Dec 2026 | §9 |
| 10 | Target scale about 500,000 users | David, 30 Nov 2026 | §1.1, §14 |
| 11 | Restore the old Railway MySQL to end the outage | David, 1 Dec 2026 | §6.4 |
| 12 | Every FoW account is new and Christex-owned under [internal planning detail removed] | David, 1 Dec 2026 | §16 |
| 13 | No internal hours or staffing in the repo | David, 30 Nov 2026 | Header |
| 14 | Offline learning is in launch scope: offline lessons and content, progress synced on reconnect. Placement test, stage assessments and certification stay online-only. Add people rather than cut scope (closes OD-9) | Decided by David 1 Dec 2026, relayed by Delivery Lead | §1.2, §19, §20 |
| 15 | Offline detail: practice quizzes work offline and never count. The placement test, stage assessments including the Stage 3 portfolio, and certificates are online-only, accepted only from a live session and blocked offline with "you need a connection". OFL-07 dropped. ADR-0011 amended in this spec; the repo change goes to the tech lead | Decided by David 1 Dec 2026, relayed by Delivery Lead (skills scope D20, D3) | §19, §20 |
| 16 | One email sign-in through Privy for everyone. No phone sign-in (ACC-06). Learners without an email get help from their District Hub Trainer at enrolment | Decided by David 1 Dec 2026, relayed by Delivery Lead (D21) | §7 |
| 17 | SMS reminders and alerts through a MoCTI-provided gateway: access by W16, testing W17 to W20, live W21. Email until then. No SMS sign-in. GAP-09 and ATT-06 are Must before W21 | Decided by David 1 Dec 2026, relayed by Delivery Lead (D22) | §21 |
| 18 | Closes OD-13: lessons completed offline and synced later count towards unlocking an assessment, the same as online ones. An expired attempt counts as an attempt unless a hub manager voids it, for example after a power cut | Decided by David 1 Dec 2026, relayed by Delivery Lead | §19.5, §19.6 |
| 19 | Closes OD-2: no question goes to MoCTI. David is the liaison, and MoCTI's servers are configured to what the project needs, so PostgreSQL at the DC is fine if OD-1 picks it. OD-14 becomes an internal list David holds as liaison, not a send to MoCTI | Decided by David 1 Dec 2026 | §6.9, §17, §18.2, §21 |
| 20 | Email: keep Resend until MoCTI provisions its mail server, then move to it. The email provider interface keeps the swap cheap | Decided by David 1 Dec 2026 | §4, §8 |
| 21 | Hub content servers are in launch scope: a signed content-pack server at each hub, pull when online, learners download on the local network and continue offline, remote update and a fleet kill switch. No learner personal data on the hub. Graded attempts stay online only to the cloud. The PWA falls back to the cloud if a hub is unavailable. | Decided by David 2 Dec 2026, relayed by Delivery Lead | §19.12, §20.7, §22 |
| 22 | The learner is the existing talent user. There is no learner role and no learner profile. Learning attaches to the talent profile. A sponsor keeps the name business | David, 2 Dec 2026 | §1.1, §2, §5 |
| 23 | Districts and hubs apply only to the 1,500 SLDTP participants, in an optional cohort record. Sign-up never asks for them. The job board keeps region | David, 2 Dec 2026 | §5 |
| 24 | Kept from Earn because they are built: referrals, submission credits, crypto (at launch, as an option; this lands in R1, before G1), Pro, rankings by skills learnt and jobs completed, AI agents, posting to FoW's own channels, and PostHog surveys | David, 2 Dec 2026 (Feature Decisions v0.3) | §1.1, §5, §8, §10, §16 |
| 25 | Earn's way of applying stays. Recording payments is in launch scope (changed by David on 2 Dec 2026, row 32). Grants, hackathons, chapters, the activity feed and the Superteam pages go | David, 2 Dec 2026 | §3.3, §5, §8 |
| 26 | Database: Postgres on Neon (Neon Scale, aws-eu-central-1), PostgreSQL 17 at the DC. Prisma with @prisma/adapter-pg. The app uses the pooled connection string, migrations use the direct one. Done in the keep-list cleanup as its own PR, after the removal PRs and before the fresh baseline (FND-09). Closes OD-1 | David, 2 Dec 2026 | §6, §15, §16, §18.2 |
| 27 | Every open CTO recommendation is accepted. Q1 to Q12 are confirmed one by one (§18.2). The spec is agreed | David, 2 Dec 2026 (17:46) | Header, §18.2 |
| 28 | Removed public URLs redirect where a kept page replaces them, and return 404 otherwise | David, 2 Dec 2026 | §3.3 |
| 29 | Nothing is carried over from the interim MySQL database (FND-01). Every user and business signs up fresh. Closes OD-10. FND-01 covers only the interim MySQL and pilot data, not hub training records. | David, 2 Dec 2026 | §6.1, §6.4, §16, §17, §18.2 |
| 30 | Biome replaces oxlint and oxfmt. Tables and columns map to Postgres snake\_case in the fresh baseline | David, 2 Dec 2026 | §4, §12 |
| 31 | Earncognito is removed entirely, with no stopgap. Its callers (business verification, spam disputes, listing reports, and announce and unpublish) write replacement rows to our database in cleanup PR 5\. The in-app admin queues (F-21, F-29, F-39) are a deliverable before G1 (R1) | David, 2 Dec 2026 | §3.3, §8 |
| 32 | Recording payments (F-50) is in launch scope. When a business marks a winner paid, the payment is stored in a new Payment table linked to Submission, added in R1 by the additive migration R1-DB-01, not in cleanup PR 7 (CTO ruling, 8 Dec 2026), with the shape in ADR-0030 (amount, currency, method, external reference or transaction hash, recorded-by with role, recorded-at, status; Payment.recordedBy is the business member or admin who records it. Business members can record only payments on their own business's submissions. A crypto payout row is written only after on-chain confirmation, with the transaction hash. Admin corrections are append-only correction rows that point at the row they correct, and they are audit-logged; existing rows are never edited in place). isPaid is derived from it or kept in sync. paymentDetails folds into it and paymentSynced is kept until R1-DB-01. Airtable is removed. Changes decision 25 | David, 2 Dec 2026 | §8, §18.1 \#25 |
| 33 | ADR-0029 to ADR-0036 are reserved for the cleanup method, payment recording, Neon adapter-pg, baseline schema rules, signed packs, the hub image, outbound messaging and cloud-to-DC replication. ADR-0037 is reserved for AI help through OpenRouter, now that OD-8 is closed. The hub image is ADR-0034, not ADR-0019 (ADR-0019 remains the accepted FoW project stack). Neon is ADR-0031, not ADR-0025. | CTO, 2 Dec 2026 | §4, §6.10, §22.6 |
| 34 | Lane H launch infrastructure: pack build is a scheduled GitHub Actions job (ADR-0033). Cloud Run is not used for packs at launch. Packs are stored in a GCS bucket in europe-west1. The hub image registry is Artifact Registry in europe-west1. DNS for the pack domain is Cloudflare, which provides the DNS-01 API. The pack domain is packs.\<production-hostname\>, and packs.\<interim-christex-hostname\> until the MoCTI name is in use. The CTO holds custody of the content-signing key, kept as a secret scoped to a protected GitHub Actions release environment, with an offline backup held by the CTO. | CTO, 2 Dec 2026 | §9, §16, §22 |
| 35 | Where a Scope and Roadmap row has no section in this spec, that row defines the behaviour. The tech lead writes a short design note in the slice's PR. New tables for those items are additive migrations (R-18). The PR 7 baseline is the 40-table prototype; Payment is not in it and is added in R1 by the additive migration R1-DB-01 (CTO ruling, 8 Dec 2026). PracticeResult and ProgressEventReceipt are not in it; they are added later by additive migration (ADR-0032). docs/data-model-final.md is updated in the baseline PR to show the 40 tables. Further changes to it and to §5 go by change request. Any new external service or storage pattern needs an ADR. | CTO, 2 Dec 2026 | §5, R-18 |
| 36 | Cleanup PR 5 only writes Earncognito-replacement rows. The admin queues (F-21, F-29, F-39) are a deliverable before G1 (R1). | CTO, 2 Dec 2026 | §8, §18.1 \#31 |
| 37 | Payment records are a new Payment table linked to Submission, added in R1 by the additive migration R1-DB-01, not in the PR 7 baseline (CTO ruling, 8 Dec 2026). Fields: amount, currency, method (fiat or crypto), external reference or transaction hash, recorded-by, recorded-at and status. Payment.recordedBy is the business member or admin who records it, with the role stored. Business members can record only payments on their own business's submissions. A crypto payout row is written only after on-chain confirmation, with the transaction hash. Admin corrections are append-only correction rows that point at the row they correct, and they are audit-logged; existing rows are never edited in place. isPaid is derived from it or kept in sync. paymentDetails folds into it and paymentSynced is kept until R1-DB-01. The shape is in ADR-0030. | CTO, 2 Dec 2026 | §5, §8, ADR-0030 |
| 38 | OD-3 to OD-8, OD-11, OD-12 and the remaining Proposed tags are decided on the CTO's recommendations, accepted by David 2 Dec 2026\. OD-5 (the actual interim and production domain names) and OD-6 / R-30 (MoCTI's written approval of the sub-processor list) still need David to complete those actions. MoCTI contact goes through David only. | CTO recommendation, accepted by David 2 Dec 2026 | §18.2, §10, R-30 |
| 39 | Releases: R0 Foundation; R1 March UAT and G1 production go-live; R2 Trainers ready; R3 Learner launch; R4 Stage 3; R5 Later items; R6 DC cutover and acceptance. The March UAT runs on production using synthetic test accounts tagged at creation; their domain data is purged after UAT, and their audit rows are kept, flagged as synthetic and excluded from reports. MoCTI UAT scripts cover the learning journeys plus the job journeys J3 to J7, J13, J17 and J29. Crypto, referrals, credits and agents are out of the scripts \[Decided, David, 2 Dec 2026, C5\]. Staging remains the rehearsal environment. Crypto at launch and the admin queues land in R1, before G1. | CTO, with Delivery Lead and tech lead, 2 Dec 2026 | Header, §9 |
| 40 | Tech lead change request 1 is accepted. PracticeResult and ProgressEventReceipt are deferred from the PR 7 baseline (ADR-0032) and added later by additive migration; docs/data-model-final.md has 41 tables. The Neon PR keeps relationMode prisma; PR 7 switches to real foreign keys in 0000\_baseline, with indexes. A MoCTI viewer role is added: read-only, aggregate and programme data only, no personal data, sessions audit-logged, admin-created (section 2, ADR-0006). The k6 300-user test is an R1/G1 gate; the J26 low-bandwidth budget is in section 14\. Payment.recordedBy is the business member or admin who records it, with the role stored; business members can record only payments on their own business's submissions; a crypto payout row is written only after on-chain confirmation, with the transaction hash; admin corrections are audit-logged, not edited in place. Training opportunities are courses with eligibility (CAT-05), not an Opportunity.kind. Synthetic UAT accounts are tagged at creation; their domain data is purged after UAT; their audit rows are kept, flagged as synthetic, and excluded from reports. | CTO, 2 Dec 2026 | §2, §5, §6.3, §8, §14, ADR-0006, ADR-0030, ADR-0032 |
| 41 | Course Q\&A (C4, GAP-06): course authors, who are admins, answer and moderate by default. An admin can add a hub trainer or a business expert per course. Standing rule: the admin adds each hub's District Hub Trainer to the courses that hub's cohort takes. No new role. Closes Q11 / GAP-06. | David, 2 Dec 2026 (23:07) | §2, GAP-06 |
| 42 | UAT scope (C5): MoCTI UAT scripts cover the learning journeys plus the job journeys J3 to J7, J13, J17 and J29. Crypto, referrals, credits and agents are out of the scripts. UAT runs on production with synthetic accounts (decision 39). | David, 2 Dec 2026 (23:07) | Header, §9, §18.1 \#39 |
| 43 | Training history (C6): hub training records that have a lawful basis are imported into the 24-month history in R3, provided MoCTI supplies the records and the lawful basis before R3 sizing (through David only). Otherwise history starts at go-live for that hub. FND-01 no data carried over covers only the interim MySQL and pilot data, not hub training records. | David, 2 Dec 2026 (23:07) | §6.4, §18.1 \#29 |
| 44 | Learners outside the cohort (Q5): the full learning path (placement tests, assessments, certificates) is open to everyone. Non-cohort users are reported separately from the 1,500-person cohort in MoCTI reports. | David, 2 Dec 2026 (23:07) | §5, §6.6 |
| 45 | "First load" means eager (non-deferred) JavaScript per route. The budget is 200 KB gzipped eager JavaScript per route and 500 KB gzipped total JavaScript per route (D1 in the R0 exit bar). | CTO, 3 Dec 2026 | §14 |
| 46 | Notifications are a cross-cutting platform service at src/sldtp/platform/notifications, not src/sldtp/notifications. | CTO, 3 Dec 2026 | §21 |
| 47 | Six modules in src/sldtp/: auth, learning, skills, hubs, admin and platform. There is no jobs module. The job board stays a feature in the kept Earn code. | CTO, 3 Dec 2026 | §3.3 |
| 48 | Learn data mapping: Stage is Course.stage; Module is Lesson.section; Programme and Track are labels, not tables. Quiz.kind is not in the current schema; where the spec uses quiz kinds, adding Quiz.kind is a build item. | CTO, 3 Dec 2026 | §5, §19, §20 |

### 18.2 Closed items and remaining actions

| \# | Question | Recommendation | Blocks |
| :---- | :---- | :---- | :---- |
| OD-1 | Database engine | Closed. Postgres on Neon, with @prisma/adapter-pg, the pooled URL for the app and the direct URL for migrations, moved in the cleanup as its own PR after the removals and before FND-09. Decided by David 2 Dec 2026 (§18.1 \#26). Re-measured on v0.3 first, as Q9 asked | Cleanup and baseline PRs, PR \#25, Neon setup, §23, Inception Report |
| OD-2 | **Closed.** No question goes to MoCTI. David is the liaison, and MoCTI's servers are configured to what the project needs, so PostgreSQL at the DC is fine if OD-1 picks it. Decided by David 1 Dec 2026 (§18.1 \#19) | n/a | n/a |
| OD-3 | Closed. Recovery targets: RPO 15 minutes, RTO 2 hours for DC-to-cloud failover. CTO recommendation, accepted by David 2 Dec 2026\. Still to be put to MoCTI (R-14). | n/a (accepted; MoCTI confirmation still required) | Inception Report, R-14 |
| OD-4 | Closed. At handover, create new MoCTI accounts with a full rotation, rather than transferring the Christex accounts. CTO recommendation, accepted by David 2 Dec 2026\. Cleaner ownership. | n/a | Handover plan, W30 |
| OD-5 | Closed on the approach, open on the names. Domain: a Christex-registered interim name, moved to MoCTI's name at go-live. CTO recommendation, accepted by David 2 Dec 2026\. David still needs to confirm the actual interim Christex name and the MoCTI production name. Contact with MoCTI goes through David only. | n/a (David still confirms the actual names) | Resend, Privy origins |
| OD-6 | Closed on the list, open on MoCTI's written approval. Sub-processor list: Privy, Resend, Cloudinary, Sentry, PostHog, OpenRouter, Neon, Upstash, Vercel, the Solana RPC provider, Jupiter, CoinGecko, Google Cloud (GCS and Artifact Registry) and Cloudflare DNS. CTO recommendation, accepted by David 2 Dec 2026\. MoCTI's written approval is still required before G1 (R-30) and goes through David only. | n/a (MoCTI written approval still required, through David) | G1 (R-30) |
| OD-7 | Closed. Cloudinary plan and EU data region: the plan that gives EU storage and video streaming, if the price fits. CTO recommendation, accepted by David 2 Dec 2026\. | n/a | Cloudinary setup |
| OD-8 | Closed. AI features at launch, the OpenRouter monthly cap, and the data rule: task-writing and review help only; no personal data in prompts (no email, phone, NIN, gender or disability data); prompts carry task text only; OpenRouter is set to providers that do not train on or retain prompts; a hard monthly credit cap. CTO recommendation, accepted by David 2 Dec 2026\. | n/a | OpenRouter setup |
| OD-9 | **Closed.** Offline learning is in launch scope, with assessments and certification online-only. Decided by David 1 Dec 2026, relayed by Delivery Lead (§18.1 \#14) | n/a | n/a |
| OD-10 | Pilot data from Railway: invite-and-accept import of learners and employers, or archive only | Closed. Nothing is carried over from the interim MySQL database (FND-01). It is archived, then deleted. Decided by David 2 Dec 2026 (§18.1 \#29) | n/a |
| OD-11 | Closed. Cloud availability target: 99.5% a month. MoCTI sets the DC target. CTO recommendation, accepted by David 2 Dec 2026\. | 99.5% a month | Inception Report |
| OD-12 | Closed. SRD §3.7 asks to "allow quiz attempts offline, then upload results". With assessments online-only, only practice quizzes, which never count, can be answered offline (OFL-04). State this in the W4 Design Report as the integrity choice, with practice quizzes offline. The Scope and Roadmap lists it with the deviations (Q2). CTO recommendation, accepted by David 2 Dec 2026\. | n/a | W4 Design Report, UAT plan |
| OD-13 | **Closed.** (a) Lessons completed offline and synced later count towards unlocking an assessment, the same as online ones; (b) an expired attempt counts as an attempt unless a hub manager voids it, for example after a power cut. Decided by David 1 Dec 2026, relayed by Delivery Lead (§18.1 \#18) | n/a | n/a |
| OD-14 | Internal list of SMS gateway points that David holds as liaison, not a send to MoCTI \[Decided, David, 1 Dec 2026\]: (1) API style (REST, SMPP or other), documentation and a test environment; (2) authentication, and separate staging and production credentials; (3) public endpoint or VPN, and whether calls must come from fixed IP addresses; (4) sender ID, and which networks it reaches (Orange, Africell, Qcell); (5) throughput limits, quotas, cost per message and who pays; (6) delivery receipts by callback or status lookup, with format and authentication; (7) a client reference for de-duplication; (8) GSM-7 and Unicode support, and multi-part messages; (9) inbound replies and STOP handling; (10) error codes, retry advice, maintenance windows and support contact; (11) who operates the gateway, where message logs are kept and for how long; (12) rules on consent, content and sending hours; (13) test numbers for W17 to W20 and whether tests are charged; (14) whether the same gateway serves the DC deployment from inside MoCTI's network; (15) confirmation of access by W16 | David settles these with MoCTI as liaison, so the adapter is ready before access at W16 | GAP-09d, ATT-06 by SMS |

Decided by David, 2 Dec 2026 (Q1 to Q12). At 17:16 David said that anything he left unmarked meant he agreed. At 17:46 he said yes to every CTO recommendation. The Questions tab of Feature Decisions v0.4 records each answer as David, 2 Dec. These are decisions:

Q1 names shown to users: job or opportunity, paid task, opportunity, and business. Q2 paid tasks are open to everyone, cohort members included, and recording payments is in launch scope (F-50, §8). Q4 grants are removed. Q5 the activity feed and submission likes are removed. Q6 an admin approves each new business before its first post. Q7 one codebase and one deployment, cloud first, then the MoCTI data centre (§15). Contact with MoCTI goes through David only. Q8 kept Earn code stays where it is. Q9 the Neon move was re-measured on v0.3 (§6). David then decided OD-1: Postgres on Neon. Q10 the Telegram alert bot is removed, and Earncognito goes entirely, with no stopgap. Q11 hub staff and course staff are permissions, not roles. Q12 agents stay as built, spend credits and are labelled as agent work.

Open item for the tech lead: at the v0.3 data size, the DC database disk in §23 (its section 3.9) needs about 400 GB, not 200 GB (§6.6).

## 19\. Offline learning architecture

**Decision** \[Decided, David, 1 Dec 2026, relayed by the delivery lead; was OD-9\]. Offline learning is in launch scope. Learners can open downloaded lessons and content and answer practice quizzes without a connection, and their progress syncs when they are back online. Practice quizzes never count towards results. The placement test, stage assessments (including the Stage 3 portfolio) and certificates are online-only, to prevent cheating. OFL-07, offline quiz submission, is dropped. The approach is to add people rather than cut scope (§20). The details are in the FoW Scope and Roadmap, D20 and OFL-01 to OFL-07 \[Decided, David, 1 Dec 2026, relayed by Delivery Lead\]. Hub content servers, which serve the same packs on the hub network, were added on 2 Dec 2026 (§19.12, §22).

**What this section changes in the repo.** ADR-0011 (27 Nov 2026\) already picks Serwist and an idb-keyval outbox, and this section keeps both. **ADR-0011 is amended by this spec.** ADR-0011 says quiz attempts are queued offline and scored at sync, and that certificates and COURSE skills are issued at sync. As amended: the placement test, stage assessments (including the Stage 3 portfolio submission) and certificates are online-only; the server accepts an attempt only from a live session (§19.6); the outbox carries lesson progress and practice-quiz results only; at sync nothing is scored towards a result and no stage, certificate or skill is issued. Serwist, idb-keyval, the versioned lesson caches and the idempotent sync endpoint stay as ADR-0011 has them. The repo change goes to the tech lead: amend ADR-0011, docs/architecture/data-flow.md, docs/data-model-final.md and docs/yagni-cuts.md in the OFL-05b PR (§20). Facts in this section were checked at develop 6b57b4ac (1 Dec 2026).

![Offline architecture][image5]

flowchart LR  
  UI\["/learn shell"\] \--\> SW\["Service worker (Serwist)"\]  
  SW \--\> PC\[("Precache: app shell")\]  
  SW \--\> LC\[("Cache API: lesson-slug-vN")\]  
  UI \--\> IDB\[("IndexedDB: snapshot, downloads, outbox, analytics")\]  
  SW \-- download on tap \--\> BUN\["/api/learn/bundle, /api/learn/versions"\]  
  SW \-- download on tap, CORS \--\> CDN\["Cloudinary offline renditions"\]  
  IDB \-- flush when online \--\> SYNC\["/api/learn/sync"\]  
  IDB \-- flush when online \--\> PH\["PostHog EU"\]  
  UI \-- network only \--\> ASM\["/api/learn/assessments/\*"\]

### 19.1 What works offline

| Works offline | Needs a connection |
| :---- | :---- |
| The /learn shell, the learner's course list and progress as last synced | Sign-in, sign-up and the admin and hub manager step-up |
| Downloaded lessons: text, video, audio, captions, PDFs and images | Enrolling in a course |
| Marking a lesson complete and the resume point, queued for sync | The placement test, stage assessments, the Stage 3 portfolio submission and every quiz that counts towards a result. They show a "you need a connection" block |
| Practice quizzes (OFL-04): answered and marked on the device, with results queued and synced. They never count towards a stage result | Certificates: issue, download and the public QR verification page |
| Analytics events, queued | Jobs, applications, business, hub staff and admin screens. They show a "you need a connection" page |

### 19.2 Service worker and PWA approach

**Pick: Serwist 9.6 in config mode, as ADR-0011 says** \[Decided, ADR-0011; re-confirmed here\].

| Option | For | Against | Verdict |
| :---- | :---- | :---- | :---- |
| next-pwa 5.6 (in the repo today) | Already installed | A webpack plugin. Under Next 16's Turbopack build it emits no sw.js (ADR-0011). Last published in August 2022 \[Measured, npm view\]. Wraps Workbox 6 | Delete it |
| @ducanh2912/next-pwa | Maintained fork of next-pwa | Its author moved the project to Serwist. Last published September 2024 \[Measured, npm view\] | No |
| **Serwist 9.6 (serwist, @serwist/next, @serwist/cli)** | Workbox's successor, maintained (9.6.0 published 25 Nov 2026 \[Measured\]). Config mode runs after next build, so it works with Turbopack and the Pages Router. It generates the precache manifest with a revision per file. It ships the strategies we need: precache, cache-first, network-only, navigation fallback, and range requests for cached video | Two build-time packages and a post-build step that CI and the Dockerfile must run | **Chosen** |
| Hand-written worker | No dependency. Full control | We would write the precache manifest, revision hashing, update flow, range requests and quota handling ourselves. Those are where offline bugs live. Rejected once already (ADR-0011, cut C3) | No |

How it fits the app:

* **Build.** next build && serwist build writes public/sw.js. The build runs once per environment (ADR-0021), so each environment gets its own manifest. The Dockerfile already copies public/ into the runtime image \[Measured, Dockerfile line 50\], so the same sw.js ships to Vercel and to the MoCTI container. CI fails if public/sw.js is missing or its manifest lacks the /learn shell (ADR-0011 confirmation step).

* **Scope.** Registered at /, so it can intercept Cloudinary fetches made from /learn pages. It routes only /learn/\*, /api/learn/bundle/\*, /api/learn/versions, Cloudinary media, and pack objects from a discovered hub origin (§19.12, §22). Everything else passes straight to the network. /api/learn/assessments/\*, /api/learn/sync, certificate routes and PostHog are network-only.

* **Pages.** Offline pages cannot use getServerSideProps, because there is no server to render them. The learner pages under /learn are static Pages Router pages with no data fetching at build time. They fetch from /api/learn/\* when online and read from the Cache API and IndexedDB when offline. The dynamic route /learn/\[course\]/\[lesson\] is served offline by a navigation route that maps any /learn/\* URL to its precached HTML. No offline page depends on /\_next/data/\<buildId\>/\*.json.

* **Precache budget.** Precache only the /learn pages, the chunks they load and the offline page, filtered from the Next build manifest. Jobs, employer and admin chunks are not precached. Target: under 1.5 MB compressed for the first install \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

* **Install.** A web app manifest with name, icons and start\_url: /learn. The install prompt is offered after the first download, not on first visit. Installing helps: on iOS it exempts the site from Safari's seven-day data removal (§19.4).

* **Headers.** sw.js must be served with Cache-Control: no-cache on Vercel (next.config.ts headers) and by Nginx at the DC. The CSP (ADR-0023) adds worker-src 'self' and manifest-src 'self', and keeps Cloudinary and the pack hostnames (§22.3) in connect-src and media-src.

* **Kill switch.** NEXT\_PUBLIC\_OFFLINE\_ENABLED=false makes the next build ship a worker that removes the app-shell caches and unregisters itself. It never deletes the outbox, so queued progress is not lost.

* **Same origin, always.** The service worker, Cache API and IndexedDB belong to one origin (scheme, host and port). If the production hostname changes, every download and every unsynced event stays behind on the old hostname. So the production domain must be final before the first learner downloads a lesson (OD-5), and the DC cutover keeps the same hostname by moving DNS (§15). Risk K10.

Pack bytes may be fetched from a second HTTPS origin (a hub or the cloud object store). That origin must be a real DNS name with a certificate from a public certificate authority. http, .local names, raw LAN addresses, and a custom certificate authority on the phone are out, because learner browsers will not treat them as a trusted source for these fetches (K22). The worker still controls only the app origin.

### 19.3 What gets cached, and downloads from the object store or a hub

| Data | Where | When | Size |
| :---- | :---- | :---- | :---- |
| App shell: /learn HTML, JS and CSS chunks, offline page, icons | Serwist precache | On the first visit to /learn | Under 1.5 MB \[Decided, CTO recommendation, accepted by David 2 Dec 2026\] |
| Learner snapshot: internal user ID, display name, enrolments, progress as last synced | IndexedDB | After each online load of /learn | A few KB |
| Lesson text and metadata for lessons opened online | Cache API | When opened online. Text only, no media | A few KB per lesson |
| Lesson bundle: lesson text, section order, practice quizzes with their answers, media URLs per quality with byte sizes. Never placement or stage assessment content | Cache API, lesson-\<slug\>-v\<version\> | Only when the learner taps Download | Tens of KB per course |
| Video, audio, captions, PDFs, images | Same cache as the bundle | Only when the learner taps Download | See the table below |

Downloads happen only when the learner chooses them, because mobile data costs learners money. The download screen shows each course's and each lesson's size for the chosen quality before anything is fetched. A learner can download one lesson or a whole course, and delete either.

**Video for offline use.** Online playback keeps Cloudinary adaptive streaming (§14). Downloads use single progressive MP4 files, because one file per lesson is simpler to cache, check and delete than hundreds of streaming segments. Cloudinary makes the offline renditions at upload time as eager transformations, so a learner never waits for an on-the-fly video transform.

| Option | Video | Audio | About 10 minutes of lesson \[Assumption until measured on real lessons in OFL-02a\] |
| :---- | :---- | :---- | :---- |
| Audio only | None. Slides or a still image come from the bundle | AAC mono, 48 kbps | 4 MB |
| Data saver (240p) | H.264, 426 x 240, about 200 kbps | AAC mono, 48 kbps | 19 MB |
| Standard (360p) | H.264, 640 x 360, about 400 kbps | AAC mono, 64 kbps | 35 MB |

* **Default.** Data saver when navigator.connection.saveData is set, the effective connection type is 3G or slower, or the device reports 2 GB of memory or less. Otherwise Standard. The learner can change it at any time. Nothing above 360p is offered for download \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

* **Encoding.** H.264 baseline or main profile in MP4, which every Android phone decodes in hardware. No newer codecs for the offline files.

* **Lessons stay short.** The content team keeps video lessons to about 10 minutes (Inception Report §4.1), so one failed download costs one lesson, not a course.

* **Fetching.** The worker fetches media with CORS, never as opaque responses. Chrome counts each opaque response as several MB of quota, which would make the quota checks useless. Cloudinary's CORS headers on the delivery domain are checked in the spike (OFL-00). The same CORS rule applies when the pack comes from a hub origin (§19.12).

* **Playback.** \<video\> asks for byte ranges. The worker answers range requests from the cached full file (Serwist range-request plugin). The cache stores only full 200 responses, never partial 206 ones.

* **Failure.** A failed or interrupted download retries the whole lesson file, up to three times with back-off. A course download goes lesson by lesson, so finished lessons stay usable. Resumable byte-range downloads are slice OFL-02f. It is built only if the spike or the first field tests show whole-file retries failing on hub networks.

* **Cost.** Downloads from the cloud object store are Cloudinary bandwidth. Downloads at 1,500 learners are small, but at the 500,000-user design target they need to be in the Cloudinary plan choice (OD-7). Downloads from a hub stay on the local network and do not use that bandwidth (§22).

### 19.4 Device storage, IndexedDB and quota

* **Split.** Responses (bundles and media) go in the Cache API. Small structured records go in IndexedDB through idb-keyval, one store each, created with createStore: learner, downloads, outbox, analytics. Nothing goes in localStorage (synchronous, capped at 5 MiB per origin).

* **Quotas** \[Inferred, MDN "Storage quotas and eviction criteria", checked 1 Dec 2026\]. Chrome and Android Chrome let one origin use up to 60% of total disk. Firefox allows the lower of 10% of disk or 10 GiB, or 50% when storage is persistent. Safari on iOS 17 and later allows about 60% of disk in the browser, and about 15% inside other apps' web views unless the site is installed to the home screen. These numbers come from total disk size, not free space. On a 16 GB or 32 GB phone that is nearly full, a download can still fail with QuotaExceededError.

* **Eviction.** Data is best-effort by default. Under storage pressure, the browser deletes the least recently used origin's data, all of it at once, including the outbox. Safari also deletes script-written data for a site with no user interaction in seven days, unless it is installed to the home screen.

* **What the app does.** Call navigator.storage.persist() on the first download. Call navigator.storage.estimate() before every download, and refuse it with a clear message when it would take usage past 80% of the reported quota. Cap the learner's downloads at 2 GB by default, changeable in settings \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. Handle QuotaExceededError on every write: stop, delete the half-written lesson and tell the learner. Flush the outbox whenever the device is online, so an eviction loses as little as possible. The help page tells iOS learners to install the app and open it at least weekly.

### 19.5 Progress sync protocol

Offline progress is a queue of events. The server is the only place where progress becomes official, and the sync endpoint can record lesson progress and practice-quiz results only. It cannot record an assessment result, a stage, a certificate or a skill.

**Event** (stored in the outbox store):

| Field | Meaning |
| :---- | :---- |
| clientEventId | UUIDv7 made on the device. The idempotency key |
| learnerId | Internal user ID of the learner signed in when the event was made |
| type | lesson.completed, lesson.position or practice.result. Nothing else is accepted |
| courseId, courseVersion, lessonId | What the event is about, and which downloaded version it came from |
| occurredAt | Device time. Never trusted on its own |
| positionSec | Resume point, for lesson.position only. A practice.result carries quizId, score and answers instead |

**Client.** Events are written to IndexedDB before the UI shows the change. The outbox flushes on page load, on the online event, when the page becomes visible, and from Background Sync where the browser has it (not iOS). Batches hold up to 100 events, oldest first. The client deletes an event only after the server answers applied, duplicate, ignored or rejected for it. On a network error or a 5xx it keeps the event and backs off. On a 401 it waits for sign-in (§19.7).

**Server: POST /api/learn/sync.**

1. Verify the Privy token and load the user, as on every API route (§7). Rate-limit per user.

2. Validate the batch with zod: at most 100 events and 64 KB.

3. For each event, in one transaction: insert clientEventId into ProgressEventReceipt. If it is already there, answer duplicate with the stored outcome and do nothing else.

4. Reject (rejected) any event whose learnerId is not the token's user, whose type is not on the list, whose lesson is not in that course, or whose learner is not enrolled.

5. Answer ignored if the lesson was removed from the course after the learner downloaded it.

6. Apply the conflict rules below and answer applied.

**Conflict rules.**

* lesson.completed: completion is a union and never goes back. The earliest time wins. The time used is occurredAt clamped to between the enrolment time and the time the server received the event, so a wrong device clock cannot backdate or postdate it.

* lesson.position: the latest clamped occurredAt wins for that lesson. Ties go to the latest received.

* practice.result: every result is kept as its own PracticeResult row. Practice results never count towards a stage, a completion or a certificate. They feed the learner's practice history and reports.

* Completions recorded online and offline merge by the same rules. LessonProgress.source records which path set it.

**What sync can never do. Sync records lesson progress and practice results only.** Whether a learner may start an assessment is worked out by the server when the learner presses Start (§19.6), from the database rows at that moment. Lesson completions that have been synced count towards unlocking the assessment, the same as online ones \[Decided, David, 1 Dec 2026, relayed by Delivery Lead; closes OD-13\]; unsynced ones do not exist for the server. Sync never scores a quiz, moves a learner to a stage, completes an enrolment, or issues a certificate or skill. Those happen only in the online assessment submit handler, the hub attendance and CSV paths, or admin actions. A forged sync request can at most mark lessons complete, which a learner can already do online with one click. The assessments are the gate.

**Schema changes** (by migration after the baseline, on Postgres, OD-1):

| Table | Change |
| :---- | :---- |
| New ProgressEventReceipt | clientEventId (primary key), userId, type, outcome, receivedAt. Rows older than 90 days are purged \[Decided, CTO recommendation, accepted by David 2 Dec 2026\] |
| New PracticeResult | clientEventId (unique), userId, quizId, score, answers, occurredAt (clamped), receivedAt. Never read by the completion rule, stage logic or certificates |
| LessonProgress | Add source (ONLINE, OFFLINE\_SYNC), positionSec, positionAt. clientId is replaced by the receipts table and dropped |
| QuizAttempt | Add status (STARTED, SUBMITTED, EXPIRED, VOIDED), startedAt, expiresAt and submittedAt, all server time, and sessionId, the Privy session that started it. Drop clientId, overLimit and the device-time answeredAt: attempts are now created online, and the server refuses a start beyond maxAttempts |
| Quiz | Add kind (PLACEMENT, STAGE, COURSE, PRACTICE). Quiz.kind is not in the current schema; adding it is a build item. The target schema has one quiz per course and no placement test yet; the one-quiz-per-course rule is relaxed so a course can carry practice quizzes. Every kind except PRACTICE is online-only |
| Course | version already exists. The publish action bumps it in the same transaction as any lesson change, so nobody has to remember to |

### 19.6 Online-only assessments, placement and certification

The UI hides Start when offline, but the server is the control. Each rule below is enforced in the API and has an API test.

* **No questions on the device before an attempt.** Lesson bundles never contain questions or answers for placement, stage or course quizzes. Practice quizzes are a separate kind (PRACTICE), using the new Quiz.kind field (a build item), and the only questions that are downloaded.

* **Live session only.** Every assessment route (placement, stage and course quizzes, the Stage 3 portfolio submission, certificate issue and download) verifies the Privy access token on the request, so it must be unexpired, and the attempt is bound to the token's session (sid). A submit from another session, a request replayed later, or anything arriving through the sync endpoint is refused.

* **Connection block.** When the device is offline, these routes show a "you need a connection" block instead of the assessment. The service worker serves the block from the precache for navigations to them. It is for the learner; the server rules are the control.

* **Stage 3 portfolio (STG-04).** Artefacts upload online, straight to Cloudinary with a signed upload, and the submission is accepted only from a live session. Nothing for the portfolio is queued offline. The District Hub Trainer marks it online.

* **Start.** POST /api/learn/assessments/:quizId/start needs a valid Privy token. The server checks eligibility from the database at that moment: enrolment, stage, lesson completion, attempts left. It creates a QuizAttempt row with status \= STARTED, server startedAt and expiresAt (the time limit, or 60 minutes if the quiz has none \[Assumption\]), and returns the questions without answers.

* **Submit.** POST /api/learn/assessments/attempts/:id/submit accepts answers only for a STARTED attempt owned by the token's user and only before expiresAt plus a 2-minute grace period, by server time. A retry of the same submit returns the stored result. Scoring happens on the server; the answer key never leaves it.

* **Expiry.** An attempt not submitted in time becomes EXPIRED and counts as an attempt unless a hub manager voids it, for example after a power cut or a lost connection \[Decided, David, 1 Dec 2026, relayed by Delivery Lead; closes OD-13\]. A voided attempt does not count against maxAttempts, and voiding writes an AuditLog row. Answers typed while the connection drops stay in memory on the page, so a learner who reconnects within the window can still submit. They are never written to IndexedDB.

* **Results.** A pass moves the learner to the next stage (placement and stage) or completes the enrolment (course), in the submit transaction. Certificates and COURSE skills are issued in that same transaction, and nowhere else apart from the hub CSV and admin paths.

* **No caching.** Assessment and certificate responses send Cache-Control: no-store, private. The service worker routes them network-only. The certificate verification page is server-rendered and never cached by the worker. A learner's own issued certificate PDF may be saved to the device like any download.

* **Sync cannot reach them.** The sync endpoint rejects every type except the two lesson events and practice results (§19.5).

* **Tests.** API tests prove that: a submit after expiry is refused; a sync batch with a quiz, stage or certificate event is rejected; no response from the bundle or sync endpoints contains a question's answer; a certificate exists only after an online pass. A unit test checks the worker's route table sends assessment and certificate routes to the network only.

### 19.7 Auth while offline

What Privy allows \[Inferred, Privy docs "Tokens" and "Access tokens", checked 1 Dec 2026\]:

* Access tokens are JWTs that expire after 1 hour by default. getAccessToken() renews them with a refresh token, which needs a network connection.

* Refresh tokens last 30 days by default (set in the Privy dashboard). After that the user signs in again with an email code. Tokens are kept in the browser's local storage by the Privy SDK. We never read or store them ourselves.

* Privy's web SDK cannot confirm a session without a network. Whether it renders while offline is checked in the spike (OFL-00). The offline shell must not wait for it.

Our rules:

* **Offline, nobody is authenticated, and nothing needs to be.** The offline shell shows the learner snapshot from IndexedDB, written at the last online load. It is for display only. With no network there is no server request to authorise.

* **Back online.** The client calls getAccessToken(). If that works, the outbox flushes. If the refresh token has expired, the learner signs in with an email code and then the outbox flushes. Nothing is lost while waiting.

* **One learner per queue.** Every event carries the learnerId it was made under. The server rejects any event whose learnerId is not the token's user. The client holds events for a learner until that learner signs in again on that device.

* **Session length.** Keep Privy's 30-day refresh token for learners \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. Longer helps learners who stay offline for weeks, but raises the risk on shared hub laptops.

* **Shared devices.** All local stores are keyed by learner. Signing out first tries to flush that learner's outbox. If it cannot, the learner is told that unsynced progress will be lost and must confirm. Then the learner's snapshot, outbox, analytics queue and downloaded lessons are deleted. A "this is a shared device" choice at sign-in turns off downloads \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

### 19.8 Cache versioning and invalidation

* **App shell.** Every build gives each precached file a revision. A new worker installs in the background and waits. The page shows "Update ready" and reloads only when the learner agrees or on their next visit. The worker never takes over in the middle of a lesson. The outbox and downloads survive updates.

* **Content.** A course's lessons live in lesson-\<slug\>-v\<version\>. On each online load, the client calls GET /api/learn/versions for the learner's enrolled courses. If a downloaded course is behind, the course shows "Update available" with the size. The bundle lists a content hash for each lesson, so only changed lessons are downloaded again. The old version stays usable until the new one is complete, and then the old cache is deleted in one step.

* **Media.** Cloudinary delivery URLs carry the asset version, so a replaced video gets a new URL and a new cache entry. Unused entries are removed with the old course cache.

* **Format changes.** The bundle carries a bundleFormat number. A shell that is too old for the server's format asks for an app update before it downloads.

* **Removed lessons.** Progress events for a lesson that no longer exists are answered ignored (§19.5).

### 19.9 Security of content on the device

* **What is stored.** Lesson content the learner is entitled to, the learner's internal ID, display name, enrolments and progress, and queued events. No email, phone, NIN, gender or disability data. No Privy tokens written by us. No questions or answer keys for the placement test or stage assessments. Practice-quiz answers are stored, because practice results never count. No CVs, applications or employer data.

* **No app-level encryption** \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. The key would have to live on the same device with no PIN, so it would add complexity and protect nothing. We rely on device encryption, the phone's screen lock, the browser's per-origin isolation, and wiping on sign-out (§19.7). The same choice as the Krio Voices capture app.

* **Lesson media is not secret.** Anyone with a downloaded lesson can copy it, as with any downloaded file. Cloudinary URLs are public today. If a content owner licenses material that must not leave the platform, it is marked not downloadable rather than protected with DRM \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

* **Integrity.** Nothing on the device is trusted by the server. Progress is checked as in §19.5, and assessments run as in §19.6.

### 19.10 Analytics while offline

posthog-js keeps unsent events in memory only, so events made offline are lost when the tab closes. So:

* While offline, the app writes events to the analytics store: event name, properties, a UUID and the original timestamp.

* When online, it sends them through posthog.capture with the timestamp and uuid options, so they land at the time they happened \[Measured, posthog-js 1.335 types\]. PostHog deduplicates a resent UUID eventually, not strictly, so the queue deletes each event as soon as its send succeeds. The flush paces itself, or sets skip\_client\_rate\_limiting, so the SDK's client-side rate limit does not drop a large backlog.

* The queue is capped at 500 events. When full, the oldest analytics events are dropped. Progress events are never dropped.

* Analytics consent applies to queued events as to live ones. The queue holds the same pseudonymous ID as live events and no email (§8).

* New launch events: practice\_quiz\_completed (with an offline flag), lesson\_downloaded, download\_failed (with the reason), lesson\_opened\_offline, outbox\_synced (with the count and age of the oldest event), quota\_exceeded. These show whether offline is working in the field.

### 19.11 Test approach

**Key offline journeys (the offline part of the skills module UAT: Scope and Roadmap journeys J14–J16; J1–J13 are the cleanup journeys. Test journey 7 is TST-09):**

| \# | Journey |
| :---- | :---- |
| O1 | Sign in, enrol, choose Data saver, download a course. The sizes shown match what was fetched |
| O2 | Go offline. Reload /learn. Open a lesson. Play and seek the video, show captions, open the PDF. Open Jobs and see "you need a connection" |
| O3 | Offline, complete two lessons. Close the tab, reopen offline: progress still shows. Reconnect: the server shows both lessons complete. Replay the same batch: no change |
| O4 | Offline, opening the placement test, a stage assessment or the portfolio submission shows the "you need a connection" block. API level: a submit from another session is refused, a forged sync event for an assessment or certificate is rejected, and no certificate is issued from synced progress |
| O5 | Start an assessment online, drop the connection, reconnect inside the window and submit. Repeat past the window: the attempt is EXPIRED |
| O6 | Let the Privy session expire while offline. Reconnect: the outbox waits, the learner signs in, the outbox flushes. A second learner signing in on the same device does not receive the first learner's events |
| O7 | Publish a new course version. The course shows "Update available". The old version works until the new one is downloaded. Progress on a removed lesson is ignored |
| O8 | Deploy a new build. "Update ready" appears. After reload the new shell runs and the outbox and downloads are intact |
| O9 | Low storage: the download is refused with a message, and no half-written lesson is left |
| O10 | Shared device: signing out flushes, then wipes the learner's data |
| O11 | Analytics made offline reach a mock PostHog endpoint with their original timestamps |
| O12 | Offline, answer a practice quiz and see the mark. Reconnect: the result syncs and shows in practice history, and no stage result changes |

**Automation. TST-09 automates O1 to O4 and O12 as test journey 7\. OFL-06 adds the rest and the real-device matrix. Playwright in CI** against a production build (service workers do not run in next dev), with serviceWorkers: 'allow', mobile Chrome emulation and browserContext.setOffline(true) for offline. The spike (OFL-00) confirms that setOffline also cuts the service worker's own fetches in the pinned Playwright version. If it does not, the tests block the network with context-level routing instead. Slow networks use Chromium's network throttling through CDP. Low quota uses CDP's quota override. A WebKit project runs O1 to O3 to catch Safari differences.

**Real devices.** Before the release candidate: a low-end Android phone (2 GB of memory, Android Go class, current Chrome) on a live Sierra Leone 3G connection at a hub and at home, a hub laptop, and an iPhone with Safari. The results go in the device matrix with the page weight and download times.

### 19.12 Hub content servers as a pack source

\[Decided, David, 2 Dec 2026, relayed by the Delivery Lead.\] Each district hub keeps a signed copy of the latest lesson packs. The box syncs when it has a connection. Learners at the hub download onto their phones over the local network and then study offline, as §19 already describes. Packs can be updated remotely. The design is in §22. This subsection records only what changes in the offline approach.

The app origin does not move. The service worker, Cache API, IndexedDB, sign-in and /api/learn/sync stay on the production HTTPS hostname (§19.2). The hub is never the app origin. It is a second, trusted HTTPS origin that serves pack bytes (the same objects the download manager already fetches from the lesson object store).

When the learner taps Download, the download manager (OFL-02c) tries the hub pack origin first, if discovery succeeds and the certificate verifies, and falls back to the cloud object store if it does not. Progress and practice results still leave the device only through POST /api/learn/sync to the cloud, including when the phone is on the hub Wi-Fi and the hub's wide-area link is up. The hub does not store learner personal data and does not relay the outbox. Graded attempts stay online-only to the cloud (§19.6). If the hub is down, not yet installed, or its certificate fails, the PWA behaves as it does today.

## 20\. Skills module re-plan: offline workstreams

Offline is in launch scope (§19). This section breaks the offline work into slices that can each be built, reviewed and tested on their own, so the delivery lead can staff them. Slices use the item IDs in the FoW Scope and Roadmap (OFL-01 to OFL-06, TST-09, and the later GAP and HUB-CS IDs). Where one item holds several buildable pieces, the slice adds a letter (OFL-02a). OFL-00 is new. OFL-07, offline quiz submission, is dropped \[Decided, David, 1 Dec 2026, relayed by Delivery Lead\]. The Delivery Lead updates the Scope and Roadmap and the Inception Report; this spec does not.

**Sizes** are relative, for staffing only. **S**: one focused PR in one area. **M**: a few PRs in one area, or one PR that touches the client and the server. **L**: several PRs across areas, or work that needs real-device testing to finish. No hours are given (header rule). The Scope and Roadmap marks OFL-01 to OFL-06 Must for the March UAT.

**Work outside offline that the slices depend on:** the keep-list cleanup PR and the database baseline (FND-09, OD-1), the /learn pages for courses and lessons (COU-02, COU-03), the Cloudinary upload pipeline for lesson video (COU-04), the placement test and stage assessments (QUZ-01 to QUZ-06, STG-02, STG-03) and the Stage 3 portfolio (STG-04). Offline slices start against stubs where the real feature is late.

### 20.1 Fresh sizes for the re-scoped items

| Item | What changed | Size |
| :---- | :---- | :---- |
| OFL-02 Download course or lesson | No assessment packaging: bundles carry lessons, media and practice quizzes only. Five slices, OFL-02a to OFL-02e, plus the conditional OFL-02f | L overall. Largest slice OFL-02c (L) |
| OFL-03 Offline progress and sync | Lesson progress and practice results only. No scoring for results and no certificates at sync, so the server side is smaller than in ADR-0011. Three slices plus the analytics queue | L overall: three M slices and one S |
| OFL-04 Practice quizzes offline | Practice only. Answered and marked on the device, synced as a result that never counts | M |
| OFL-05 Online-only guards | New assessment block (OFL-05b): live-session attempts, the Stage 3 portfolio, certificates, the "you need a connection" block, no-store and network-only routes. The old route guards for jobs, employer and admin are OFL-05a | OFL-05a S, OFL-05b M |
| TST-09 Test journey 7 | Swaps the offline-quiz step for "assessment needs a connection", adds the practice quiz, and sets up the Playwright service-worker harness that OFL-06 reuses | M |
| OFL-07 Queued offline quiz submission | Dropped | None |

### 20.2 Slices

| Slice | What it delivers | Done when | Depends on | Size |
| :---- | :---- | :---- | :---- | :---- |
| OFL-00 (new) | Spike on real devices: Privy SDK offline, Cloudinary CORS and range requests, Playwright setOffline with a service worker, persist() and quota on a low-end Android phone and an iPhone | A short written result that confirms or changes §19.2, §19.3, §19.7 and §19.11 | None. Start first | S |
| OFL-01a | Serwist config-mode build, next-pwa removed, sw.js in CI and the Docker image, no-cache on Vercel and in the DC Nginx config, CSP additions, kill switch, precache filtered to /learn | CI asserts the manifest. The worker installs on staging. The kill switch unregisters it and keeps the outbox | OFL-00. Easier after the cleanup PR | M |
| OFL-01b | /learn pages as static, client-rendered pages, navigation fallback, offline page, web app manifest and install prompt | O2 passes against stub data | OFL-01a, COU-02, COU-03 | M |
| OFL-01c | App update flow: "Update ready", no takeover mid-lesson, outbox and downloads survive | O8 passes | OFL-01a | S |
| OFL-02a | Eager offline renditions (240p, 360p, audio only) in the upload pipeline. Measured sizes per lesson and quality replace the estimates in §19.3 | Every published video lesson has all three renditions and stored sizes | COU-04. Can start with test videos | M |
| OFL-02b | GET /api/learn/bundle/:slug and GET /api/learn/versions, per-lesson content hashes, bundleFormat, publish bumps Course.version. No placement or stage assessment content in any bundle | API tests pass, including "no assessment content in any bundle" | Database baseline | M |
| OFL-02c | Download manager: quality picker with sizes, defaults by connection and memory, estimate() and persist(), per-lesson download with CORS fetches and retries, delete, progress, quota errors, the 2 GB cap | O1 and O9 pass on Android Chrome and iOS Safari | OFL-01b, OFL-02a, OFL-02b, OFL-03a | L |
| OFL-02d | Offline playback: range requests from the cache, captions, PDFs and images | Seek works offline on a low-end Android phone | OFL-02c | S |
| OFL-02e | Content updates: version check on load, "Update available" with size, changed lessons only, atomic swap, removed lessons | O7 passes | OFL-02c | M |
| OFL-02f | Resumable byte-range downloads. Skills scope OFL-02 lists "resume"; this spec meets it with per-lesson retry and builds OFL-02f only if OFL-00 or field tests show retries failing | An interrupted download resumes where it stopped | OFL-02c | M, conditional |
| OFL-03a | IndexedDB stores, learner snapshot, per-learner keys, sign-out flush and wipe, shared-device choice, the offline auth rules in §19.7 | O6 and O10 pass | OFL-00 | M |
| OFL-03b | POST /api/learn/sync: ProgressEventReceipt, PracticeResult, the LessonProgress changes, event allowlist, validation, conflict rules, per-user rate limit. Nothing scored for results, no certificates | API tests for idempotency, clamping, wrong learner and wrong types | Database baseline | M |
| OFL-03c | Client outbox: event capture, flush triggers, back-off, 401 handling, holding another learner's events, Background Sync where available | O3 passes, including a replayed batch | OFL-03a, OFL-03b | M |
| OFL-03d | PostHog offline queue and the offline events (§19.10) | O11 passes | OFL-03a | S |
| OFL-04 | Practice quizzes offline: Quiz.kind \= PRACTICE (new field to add, a build item), practice quizzes in the bundle with answers, marking on the device, practice.result events, practice history on the profile | O12 passes. Practice results never change a stage result (API test) | OFL-02b, OFL-03c, the quiz renderer from QUZ-01 | M |
| OFL-05a | "You need a connection" page for jobs, employer, hub and admin routes | Those routes show the page offline | OFL-01b | S |
| OFL-05b | Assessment block: live-session start and submit bound to the Privy session, server time and expiry, grace period, hub manager void with audit, the QuizAttempt changes and the new Quiz.kind field (a build item), Stage 3 portfolio submission online only, certificates only in the submit transaction, no-store headers, worker network-only routes, the connection block. ADR-0011 text amended in the repo by the tech lead | O4 and O5 pass. The §19.6 API tests pass | QUZ-01 to QUZ-06 and STG-04, or stubs of them | M |
| TST-09 | Test journey 7 in CI: O1 to O4 and O12 against a production build with the service worker | Green in CI on every PR to develop | Harness from OFL-00. Final version after OFL-02c, OFL-03c, OFL-04 and OFL-05b | M |
| OFL-06 | The other offline journeys (O5 to O11), the WebKit subset, throttled network and quota cases, and the real-device matrix for the release candidate | All journeys green. Device matrix filled for the release candidate | TST-09. Finishes after OFL-02d and OFL-02e | L |

### 20.3 Build order

Dependency graph (Mermaid source; the Depends on column above holds the same information):

flowchart LR

  OFL00 \--\> OFL01a \--\> OFL01b \--\> OFL02c

  OFL00 \--\> OFL03a \--\> OFL02c

  OFL02a \--\> OFL02c

  OFL02b \--\> OFL02c

  OFL02c \--\> OFL02d

  OFL02c \--\> OFL02e

  OFL02c \-.-\> OFL02f

  OFL03b \--\> OFL03c

  OFL03a \--\> OFL03c

  OFL03a \--\> OFL03d

  OFL01a \--\> OFL01c

  OFL01b \--\> OFL05a

  OFL02b \--\> OFL04

  OFL03c \--\> OFL04

  OFL00 \--\> TST09

  OFL04 \--\> TST09

  OFL05b \--\> TST09

  TST09 \--\> OFL06

  OFL02d \--\> OFL06

  OFL02e \--\> OFL06

1. **Wave 1, start together:** OFL-00, OFL-02a, OFL-02b, OFL-03b and OFL-05b. OFL-00 is short and comes first on the client side. The other four are server or content work with no client dependency.  
2. **Wave 2, after OFL-00:** OFL-01a and OFL-03a, then OFL-01b, OFL-01c and OFL-05a once OFL-01a is in. OFL-03c starts when OFL-03a and OFL-03b are in. OFL-03d follows OFL-03a. The TST-09 harness starts.  
3. **Wave 3:** OFL-02c, once OFL-01b, OFL-02a, OFL-02b and OFL-03a are in. OFL-04 once OFL-02b and OFL-03c are in.  
4. **Wave 4:** OFL-02d and OFL-02e after OFL-02c. OFL-02f only if needed. TST-09 completes.  
5. **Last:** OFL-06 closes with the device matrix.

**Critical path:** OFL-00, OFL-01a, OFL-01b, OFL-02c, OFL-02e, OFL-06. Everything else can run beside it. The most useful early start is the server half (OFL-02b, OFL-03b, OFL-05b), because it needs no client work and settles the contracts the client builds against.

### 20.4 What can run in parallel if more people are added

| Lane | Slices, in order | Notes |
| :---- | :---- | :---- |
| A. Shell and platform | OFL-00, OFL-01a, OFL-01b, OFL-01c, OFL-01d, OFL-05a | Owns the worker and the build. Holds the critical path until OFL-02c starts |
| B. Local data, sync client and practice | OFL-03a, OFL-03c, OFL-03d, OFL-04 | Starts after OFL-00. Needs OFL-03b's API contract, not its finished code |
| C. Server: content, sync and integrity | OFL-02b, OFL-03b, OFL-05b | Starts on day one. OFL-05b also needs the assessment features or their stubs |
| D. Media and downloads | OFL-02a, then OFL-02c, OFL-02d, OFL-02e, OFL-02f | OFL-02a starts on day one. OFL-02c needs lanes A, B and C to have delivered OFL-01b, OFL-03a and OFL-02b |
| E. Quality | TST-09, then OFL-06 | Starts with OFL-00's harness work and stays to the end. Owns the real-device matrix |
| F. Notifications and enrolment (not offline) | ACC-06, GAP-09a, GAP-09b, GAP-09c, ATT-06, then GAP-09d | Independent of lanes A to E. See §20.5 |
| G. SRD gap builds (not offline) | GAP-08, GAP-06, GAP-07 | Before W21. Independent of lanes A to E, except GAP-08 is built inside OFL-05b (lane C) and GAP-06 joins the OFL-05a list. See §20.6 |
| H. Hub content servers | HUB-CS-01, HUB-CS-04, HUB-CS-02, HUB-CS-03, HUB-CS-05 | Before W21 for the software. Independent of lanes A to E, except HUB-CS-03 joins the download manager (OFL-02c). Rollout to 16 hubs depends on hardware and site readiness. See §20.7 and §22. |

* Five offline lanes is the useful limit. Beyond that, slices wait on each other, and more people add review and coordination load without shortening the critical path. Lanes F, G and H are separate work and do not count against that limit.  
* OFL-02c is the one slice that needs lanes A, B and C. Agree the bundle format (OFL-02b) and the IndexedDB record shapes (OFL-03a) in the first days, so lane D can build against stubs.  
* Lanes C, E, F, G and H can be staffed by people new to the client code. Lane A should be the engineer who knows the Next.js build best, because the worker and the build are where staleness bugs start.

### 20.5 Related launch items from D21 and D22

| Slice | What it delivers | When | Depends on | Size |
| :---- | :---- | :---- | :---- | :---- |
| ACC-06 | "Has email?" step in hub enrolment, and trainer guidance for setting up a free email account. No separate sign-in route (§7) | Before W20 (Scope and Roadmap) | HUB-01, HUB-02 | S |
| GAP-09a | SMS provider interface, fake adapter, OutboundMessage queue, drain job, retries, idempotency, email fallback (§21.1, §21.2) | Before W16 | Database baseline | M |
| GAP-09b | Phone number, opt-in, opt-out, audit and erasure (§21.4) | Before W16 | GAP-09a | M |
| GAP-09c | Templates in English only at launch, GSM-7 and length test, quiet hours, rate limits (§21.5, §21.6). The template layer keeps per-locale entries for later languages | Before W16 | GAP-09a | S |
| ATT-06 | Session calendar and day-before reminders: email first, SMS from W21 | Must before W21 | GAP-09a | M |
| GAP-09d | MoCTI gateway adapter, delivery receipts, staging tests with test numbers (§21.3, §21.7) | Access by W16, testing W17 to W20, live W21 | GAP-09a to GAP-09c, OD-14 answers, gateway access | M |

### 20.6 SRD gap builds, before W21

David accepted these on 1 Dec 2026, relayed by the Delivery Lead, after the SRD gap evaluation v0.2. They are launch scope, before W21, and sit in lane G except where a slice already exists.

GAP-08 Timed tests — S. The server already times attempts in OFL-05b. This adds a per-quiz limit, a visible countdown, auto-submit, and extra time for PWD. Built inside OFL-05b for the March UAT.

GAP-06 Per-course Q\&A — M. One board per course, reusing the job-board comments feature (thread UI, polymorphic refType and refId, pin, reply, delete). The new work is a COURSE ref type, enrolment checks, answer and moderation rights from the course staff list (§2), and a staff hide. Comments are on the keep-list. Course authors, who are admins, answer and moderate by default. An admin can add a hub trainer or a business expert per course. Standing rule: the admin adds each hub's District Hub Trainer to the courses that hub's cohort takes. No new role \[Decided, David, 2 Dec 2026, C4, closing Q11 / GAP-06\]. Before W21, after course pages and enrolment. Online only (OFL-05a).

GAP-07 In-app editor — M. TipTap on admin routes only, reading and writing Markdown, plus a quiz form. TipTap is already in the repo. The work is a staff editor that keeps the existing Markdown format. Before W21, ideally during content upload (W11 to W16). Amend ADR-0015.

OFL-01d PWA install UX — S. Web app manifest, Android install prompt, and iOS Add to Home Screen guidance on /learn. The manifest and a generic prompt are already in OFL-01b. This makes the Android and iOS guidance explicit. With OFL-01b, before W21, in lane A.

### 20.7 Hub content servers, before W21

David put hub content servers back in launch scope on 2 Dec 2026, relayed by the Delivery Lead. They sit in lane H, beside lanes A to G, and are designed in §22. They are not on the offline critical path (OFL-00, OFL-01a, OFL-01b, OFL-02c, OFL-02e, OFL-06): the PWA already downloads from the cloud. HUB-CS-03 should land with or just after OFL-02c so the download manager has one place for origin choice.

HUB-CS-01 Cloud pack build and signed, versioned manifests — M. Content-addressed objects and a signed manifest, with no assessment content. Reuses OFL-02b. Before W21. Depends on OFL-02b or stubs.

HUB-CS-02 Hub content-server software — L. Pull when online, resumable and delta updates, signature checks, HTTPS serve on the LAN, health, honour the kill switch, and signed image updates. Before W21. Depends on HUB-CS-01.

HUB-CS-03 PWA discovery and fallback — M. Hub discovery, prefer the hub pack origin, verify signatures, fall back to the cloud, and a download-source label. Before W21. Depends on OFL-02c or stubs, and HUB-CS-01.

HUB-CS-04 Fleet API in the app — M. Enrol a hub, issue a device credential, health and versions, sync-now, kill switch, and certificate issue assist. Before W21. Depends on the database baseline.

HUB-CS-05 Lab and field tests — L. A reference box, then site-ready hubs: pack pull, LAN download, certificate and fallback, kill switch, and a revoke drill. Lab before W10 if a box is available; field tests as hardware arrives, aiming through W17 to W20. Depends on HUB-CS-02, HUB-CS-03 and HUB-CS-04.

Hardware procurement, site LAN, DHCP or DNS, power and physical security are dependencies only.

## 21\. SMS reminders and alerts

**Decision** \[Decided, David, 1 Dec 2026, relayed by Delivery Lead; skills scope D22\]. Learner reminders and alerts go by SMS through a gateway that MoCTI provides. MoCTI gives access by W16, SMS is tested in W17 to W20, and it goes live in W21 when learners start. Until then, email (Resend, §8) carries every reminder and alert. SMS is never used for sign-in (§7). GAP-09 (SMS reminders and alerts) and ATT-06 (session scheduling and reminders) are Must before W21. The gateway's API is not known yet; OD-14 is the internal list of points David holds as liaison, not a send to MoCTI.

### 21.1 Provider interface

All SMS goes through one module, src/sldtp/platform/notifications/sms/. Notifications are a cross-cutting platform service, not a top-level module. Product code never calls a gateway directly.

export interface SmsProvider {

  readonly name: 'mocti' \| 'fake';

  readonly capabilities: { deliveryReceipts: boolean; clientReference: boolean; unicode: boolean; maxParts: number };

  send(msg: { to: string; body: string; reference: string }): Promise\<SendResult\>; // to: E.164, reference: our message id

  parseReceipt?(req: { headers: Headers; body: unknown }): Promise\<DeliveryReceipt\[\]\>;

}

type SendResult \= { ok: true; providerMessageId: string } \| { ok: false; retryable: boolean; code: string };

type DeliveryReceipt \= { providerMessageId: string; status: 'delivered' \| 'failed' \| 'expired'; at: Date; code?: string };

* **Adapters.** mocti is the MoCTI gateway, built once the API is known (OD-14). fake records each message in a table and in the JSON log with the number masked, can be told to fail, time out or delay so the retry paths can be tested, and can emit receipts. Work starts on the fake adapter now, so nothing waits for gateway access.  
* **Selection.** SMS\_PROVIDER picks the adapter: fake in development, test, preview and staging; mocti on staging for the W17 to W20 tests, to an allowlist of test numbers only; off in production until W21, which sends every message by email; mocti in production from W21. Production refuses to start with fake.  
* **Variables** (names provisional until OD-14): SMS\_PROVIDER, MOCTI\_SMS\_BASE\_URL, MOCTI\_SMS\_API\_KEY, MOCTI\_SMS\_SENDER\_ID, MOCTI\_SMS\_RECEIPT\_SECRET, and SMS\_TEST\_ALLOWLIST on staging. They live in the platform secret stores like every other key (§10, §16). The skills scope's GAP-09 mentions admin-managed gateway credentials. This spec keeps the secret in the secret store; the admin screen shows the gateway status, the sender ID and the message counts, not the secret \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

### 21.2 Outbound queue, retries and idempotency

There is no Redis job queue at launch (§1.3), so the queue is a database table, OutboundMessage, drained by a scheduled job.

* **Enqueue.** Product code calls notify(userId, template, params, { idempotencyKey, sendAfter, expiresAt }). The key comes from the business event, for example session-reminder:\<sessionId\>:\<userId\>, and is unique, so a double click, a retried request or a second scheduler run cannot create a second message.  
* **Channel.** SMS when the provider is on and the learner has a valid number, has opted in and has not opted out. Otherwise email. Email goes through the same table and rules.  
* **Drain.** POST /api/cron/notifications runs every minute: Vercel Cron in the cloud, a cron timer on the app host at the DC, authenticated with CRON\_SECRET. It claims due rows with SELECT ... FOR UPDATE SKIP LOCKED (Postgres has it, OD-1), marks them SENDING with a lease, sends and records the result. Rows from a crashed run return to the queue when the lease expires.  
* **States.** QUEUED, SENDING, SENT, DELIVERED, FAILED, EXPIRED, and SUPPRESSED when the learner opted out or has no number at send time.  
* **Retries.** Only on retryable errors (timeouts, 5xx, throttling), after 1, 5, 15 and 60 minutes, then FAILED \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. A message past expiresAt becomes EXPIRED and is not sent: a reminder for a session that has started is no use. A failed SMS reminder falls back to email once.  
* **Duplicates at the gateway.** Our message ID goes to the gateway as the client reference, if it accepts one (OD-14). If it does not, a timeout after the gateway accepted a message can still produce a second SMS. We accept that rare case rather than lose reminders.  
* **Fields.** id, userId, channel, template, locale, params (JSON, no free text), idempotencyKey (unique), status, attempts, nextAttemptAt, leaseUntil, sendAfter, expiresAt, providerMessageId, lastErrorCode, timestamps. The phone number and the rendered text are not stored on the row; both are read at send time. Rows are purged after 90 days \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

### 21.3 Delivery receipts

* If the gateway posts receipts, POST /api/webhooks/sms/mocti accepts them, checks the shared secret or signature (and MoCTI's source addresses, if given), and moves the row to DELIVERED or FAILED. Unknown message IDs are logged and ignored. The handler is idempotent.  
* If the gateway only offers a status lookup, the drain job polls SENT rows for up to 24 hours.  
* If it offers neither, SENT is the last state, and reports count messages sent, not delivered.  
* The admin screen shows daily counts by state and template. An alert fires when failures pass 10% of an hour's sends \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].

### 21.4 Phone numbers, consent and opt-out

* **Personal data.** The number is stored on User as phoneE164, normalised and checked with libphonenumber-js. Sierra Leone numbers (+232) only at launch \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. It is never an identifier and never used for sign-in.  
* **Where it never goes.** Logs (masked to the last three digits), PostHog, Sentry, OpenRouter prompts, and CSV exports other than ones an admin may run with an audit row (§10).  
* **Opt-in.** Explicit and separate from the terms: a checkbox at enrolment or in the profile. When a District Hub Trainer enters the number at enrolment, the learner gives consent in person and the trainer records it. User gets smsOptInAt, smsOptInSource (SELF, TRAINER) and smsConsentVersion.  
* **Opt-out.** At any time from the profile, and by replying STOP if the gateway takes inbound messages (OD-14). smsOptOutAt is checked at send time, not only at enqueue.  
* **Changes.** A new number clears the opt-in until the learner confirms again. A change by a trainer or admin writes an AuditLog row. Erasure (§5) clears the number and the consent fields.  
* **Content.** Messages carry no disability, gender, score or NIN data, because phones are often shared.

### 21.5 Templates (English only at launch)

* Templates are code in src/sldtp/platform/notifications/templates/, one entry per template and locale, with named placeholders. Launch ships en only \[Decided, David, 30 Nov 2026, relayed by Delivery Lead\]: launch is English only, and Krio is reviewed after the early cohorts. The layer keeps the locale key, so adding Krio or another language later means adding template entries and running the template test, with no schema or code change. Admins pick a template. There is no free-text SMS at launch \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].  
* Launch templates: session reminder the day before (ATT-06), session changed or cancelled, enrolment confirmed, assessment or portfolio due, certificate issued. The content team reviews the English.  
* At launch every message uses en. The learner's language choice is stored and picks the locale once a second language is added. English stays the default (Inception Report D-7).  
* One SMS part holds 160 characters in GSM-7 but only 70 in Unicode. English templates fit GSM-7. If Krio is added later, its ɛ and ɔ are not in GSM-7, so Krio SMS templates would first need a GSM-7-safe spelling agreed with the content team (K19). A unit test renders every template with the longest expected values and fails if a message is not GSM-7 or needs more than two parts.  
* The email version uses the same templates, so email and SMS say the same thing.

### 21.6 Quiet hours and rate limits

* **Quiet hours.** No SMS between 21:00 and 07:00 Freetown time (UTC+0, no daylight saving) \[Decided, CTO recommendation, accepted by David 2 Dec 2026\]. A message due in quiet hours waits until 07:00. Day-before reminders are scheduled for 17:00 \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].  
* **Per learner.** At most 3 SMS a day, and one per idempotency key. Extra messages go by email \[Decided, CTO recommendation, accepted by David 2 Dec 2026\].  
* **Gateway.** The drain job sends no faster than the gateway's limit (OD-14), with a token bucket in the job, and backs off when the gateway throttles.  
* **Caps.** A daily cap on broadcast alerts per hub, and a global daily cap as a cost and abuse guard. Both are set once MoCTI states its limits and charges.

### 21.7 Build and test

* **Before access (to W16).** Interface, fake adapter, queue, consent fields, templates and email fallback, all tested against the fake adapter (GAP-09a to GAP-09c, and ATT-06 by email).  
* **W16 to W20.** The MoCTI adapter and receipts on staging, sent to allowlisted test numbers on each mobile network during W17 to W20. Cases: send, retry after a forced timeout, duplicate enqueue, opt-out honoured, quiet hours, receipts, gateway down.  
* **W21.** Production switches SMS\_PROVIDER from off to mocti after the staging tests pass.

## Appendix A. Evidence

All runs on the Christex box on 1 Dec 2026, against a fresh clone of develop at c3b6ccae. Scratch databases were local and were deleted after the runs. Scripts are kept in /workspace/fow-spec/ on the box.

**A.1 Counts.** evidence/count.sh from the repo root (excerpt of output):

models: 42  enums: 20  
@db.\* attributes total: 174  
@@fulltext: 0  
relationMode prisma: 1  
\$queryRaw (tagged): 10 in 8 files \| \$queryRawUnsafe: 6 in 2 \| \$executeRawUnsafe: 1 in 1  
JSON\_CONTAINS: 5  JSON\_EXTRACT: 5  JSON\_QUOTE: 5  JSON\_OBJECT: 4  JSON\_ARRAY: 1  
DATE\_FORMAT: 1  IF(: 1  ON DUPLICATE KEY: 1  
JSON path filters (\$\[\*\]): 15 \+ string\_contains: 1, in 5 files  
contains/startsWith/endsWith: 20 in 10 files  
42 COLLATE utf8mb4\_unicode\_ci  (0\_init)

**A.2 Kept code after the strip.** Glob expansion of docs/strip/allowlist.txt: 114 files. Files calling Prisma: 8\. Raw SQL calls: 0\. Superseded for v0.6 by A.11.

**A.3 Schemas on PostgreSQL 17.12.** provider changed to postgresql, nothing else:

target (docs/data/schema.prisma): The schema is valid. migrate diff \--from-empty: 19 CREATE TABLE, 31 FOREIGN KEY. Applied. 19 tables, 31 foreign keys.  
current (prisma/schema.prisma): Validation Error Count: 5  
  4 x Invalid referential action: NoAction (relationMode \= "prisma")  
  1 x Native type LongText is not supported for postgresql connector  
after NoAction-\>Restrict and LongText-\>Text: valid, 42 tables applied.

**A.4 Inclusion view on Postgres.** The ported view returned u1\|t\|t, u2\|f\|f, u3\|\| (no answers, so NULL), and left out the learner without consent.

**A.5 Case rules (F1).**

MariaDB 11.8, utf8mb4\_unicode\_ci: insert 'A@X.SL' after 'a@x.sl' \-\> ERROR 1062 Duplicate entry  
MariaDB: 'Abc' LIKE '%abc%' \-\> 1  
Postgres: same insert \-\> accepted (2 rows)  
Postgres: 'Abc' LIKE '%abc%' \-\> f  
Postgres with UNIQUE (lower(email)) \-\> ERROR: duplicate key value violates unique constraint

**A.6 JSON path type (F2).** Generated Postgres client, commonInputTypes.ts: path?: string\[\].

**A.7 Logical replication (F3, F4).** Two PostgreSQL 17 clusters, CREATE PUBLICATION fow FOR ALL TABLES, subscription on the second:

DC user rows after initial copy: 4  
DC AuditLog rows: 2  
sequence last\_value cloud vs DC: 2 vs (never called) 1  
DC hubs after publisher-only DDL: 0  
log: logical replication target relation "public.Hub" is missing replicated column: "region"  
DC hubs after subscriber DDL catch-up: 1

**A.8 Vercel variables.** filter\_project\_envs on [internal planning detail removed], names, targets and types only: 22 entries, 16 names (§16.5).

**A.9 Prices.** [internal planning detail removed] Neon logical replication notes (updated 9 Nov 2026): inactive slots removed after about 40 hours, subscribers keep computes awake.

**A.10 Offline checks (1 Dec 2026).** npm view: serwist 9.6.0 (modified 25 Nov 2026), @serwist/next and @serwist/cli 9.6.0, next-pwa 5.6.0 (modified 23 Aug 2022), @ducanh2912/next-pwa 10.2.9 (modified 18 Sep 2024), idb-keyval 6.3.0. Dockerfile line 50 copies /app/public into the runtime image. next.config.ts still wraps the config in next-pwa at 6b57b4ac. @posthog/types CaptureOptions has timestamp?: Date and uuid?: string, and says capture does not deduplicate resent events. src/components/providers.tsx sets loginMethods: \['email'\] and a Solana RPC config, with no embeddedWallets setting. src/app/api/user/complete-profile/route.ts line 239 calls privy.wallets().create; the file is not on the strip allowlist.

A.11 Keep-list counts (2 Dec 2026, develop at e1c7be9, local clone, no fetch). Code files under src/ and scripts/, excluding src/generated/: 1,229. Removed by the v0.3 REMOVE rows: 202 (grants 97, hackathons 41, activity feed 25, chapters 13, Superteam pages 10, Sumsub 9, Airtable 2, X login 2, Earncognito 1, ZeroBounce 1, hello route 1). Kept: 1,027, of which 1,009 are not tests. The FoW Cleanup Plan v0.1 refines this to 219 removed and 1,010 kept: it adds the X login files, the grant tranche screens, the Sheets export modal, the submission like route and the Telegram bot constants. Kept files importing Prisma: 144, with 345 model call sites in 140 files. Raw SQL: \$queryRaw 9 in 7 files, \$queryRawUnsafe 6 in 2 files, \$executeRawUnsafe 1\. MySQL-only tokens: JSON\_CONTAINS 5, JSON\_EXTRACT 5, JSON\_QUOTE 5, JSON\_OBJECT 4, JSON\_ARRAY 1, DATE\_FORMAT 1, IF( 1, ON DUPLICATE KEY 1, CAST AS SIGNED 2, and REGEXP 2 in seed scripts only. JSONPath wildcards: 11 in 3 files. array\_contains or string\_contains: 12 in 4 files. contains, startsWith or endsWith: 16 in 7 files, none with mode: 'insensitive'. mysql2: 8 seed scripts. MariaDB and PlanetScale adapters: src/prisma.ts. Distinct code files a switch touches: 29\. Scripts: keeplist.py and measure.sh on the CTO's box.

A.12 Kept schema on PostgreSQL 17.12 (2 Dec 2026). A prototype schema from the 21 kept Earn models (kyc and X-login columns dropped), 14 tables from docs/data/schema.prisma (Employer, Opportunity, OpportunitySkill and Application left out, Enrolment without hubId) and 5 new tables (CohortMember, HubStaff, CourseStaff, Placement, Report), with provider postgresql and relationMode foreignKeys. prisma validate passes. migrate diff \--from-empty gives 40 CREATE TABLE, 65 FOREIGN KEY and 26 enum types in 1,391 lines. It applied cleanly to a scratch PostgreSQL 17.12 cluster, which was then deleted. @db attributes: 35 (Text 23, VarChar 10, Decimal(9,2) 1, Date 1). Unique text columns: 24\. PracticeResult and ProgressEventReceipt (§19) are not in the prototype.

## 22\. Hub content servers

Decision \[Decided, David, 2 Dec 2026, relayed by the Delivery Lead\]. Hub content servers are in launch scope. Each hub syncs the latest content whenever it has a connection. Learners download content at the hub and continue offline. Content can be updated remotely.

Why they were out, and why they are back. The submitted technical proposal (§5.6) treated hub-level caching or local content mirrors as an optional optimisation, not a dependency for go-live, "to avoid adding operational complexity unless evidence from the Hub Readiness Scorecard justifies it." The later PWA design then made device-side downloads the launch path for offline learning (§19). The operational concern still holds: boxes, power, local DNS, certificates and fleet care are real, and rollout to the 16 hubs still depends on hardware and site readiness (K24). The product reason for leaving them out does not. Device-only downloads still pull large video over a weak or expensive link, and many learners will download at the hub; without a local copy they all share the hub's wide-area link. Remote update is now an explicit requirement. The PWA remains fully usable without a hub, so a missing box does not block learning.

### 22.1 What runs at the hub

A small content-pack server on the hub local network, not a transparent cache or a proxy of the cloud app.

A cache or proxy cannot reliably serve packs when the wide-area link is down, cannot cache HTTPS object-store traffic without breaking TLS, and cannot carry signed manifests, delta updates, health, or a kill switch. The box is a replica of published, signed lesson packs (the same bundles as OFL-02: lessons, media renditions and practice quizzes; never placement or stage assessment content, and never answer keys for graded tests).

The published artefact is a container image that runs on a Linux box at the hub, on the trainer and learner Wi-Fi. Hardware procurement, power, physical security, and the site LAN and DNS are dependencies only; they are not sized in this spec (K24).

### 22.2 How the hub syncs

The cloud publishes a versioned manifest of content-addressed pack objects (hash, size, and a signature under a cloud content-signing key). A scheduled pack-build job, run as a GitHub Actions workflow on a schedule (ADR-0033), writes packs and the manifest to a GCS bucket in europe-west1. Cloud Run is not used for packs at launch. The existing lesson media pipeline (OFL-02a, OFL-02b, Cloudinary or its successor) is the source; this job does not invent a second catalogue.

When the hub has a connection it pulls: it authenticates with a device credential, reads the manifest, verifies the signature, and fetches only the objects it does not already have. Transfers are resumable. A trainer "sync now" control and a poll on a short interval cover remote update. The hub refuses to serve an object that fails its signature or hash.

### 22.3 How the PWA picks up content

The PWA and its service worker stay on the production HTTPS origin. On the hub Wi-Fi, a name we control (a per-hub hostname under the pack domain) resolves to the box through split-horizon DNS on the hub's DHCP or DNS service. Off the hub network, the same name can point at the cloud object store, or the client falls back to the ordinary cloud media URLs.

Each hub presents a certificate for its own hostname, issued by a public certificate authority, typically through DNS-01 when the hub is online. Certificates are per box, not a shared wildcard private key. Learner phones must not be asked to install a custom certificate authority. Raw LAN addresses, .local names, and plain http are not used as pack origins, because they are not a trusted secure context on learner browsers and will fail in the download path (K22).

Discovery is a short-timeout request for a well-known document on the pack hostname, or a list of hub hostnames from GET /api/learn/versions. If discovery or TLS verification fails, the download manager uses the cloud path already specified in §19.3. The download screen shows whether the pack is coming from this hub or from the cloud. The device also verifies pack signatures.

Content Security Policy (ADR-0023) adds the pack hostnames to connect-src and media-src. The service worker may fetch those origins for pack bytes; it still controls only the app origin.

### 22.4 Fleet management and remote update

A fleet API in the Next.js app (not a new cloud service at launch) lets staff: enrol a hub and issue a rotatable device credential; see health, current pack version, last successful sync, disk and errors; request an immediate pull; and set a kill switch that stops the box serving and can unpin a bad version. The existing service-worker kill switch (OFL-01a) stays as it is. Hub software updates arrive as a signed image the box pulls when online.

### 22.5 Security and personal data

The hub holds published curriculum packs and its own device credential. It does not hold learner accounts, progress, practice results, assessment answers, or any other personal data. Progress and practice results sync from the device to the cloud only, through POST /api/learn/sync, when the phone can reach the app origin (including through the hub's wide-area link if that link is up). Graded attempts are never taken on the hub and never stored there; they stay online-only to the cloud \[Decided, David, 1 Dec 2026 and 2 Dec 2026\].

If a box is stolen or tampered with: revoke its device credential, set the kill switch, and rotate its certificate. The packs on the disk are signed public curriculum; the box still uses disk encryption where the hardware allows it. Physical locks and inventory are an operations dependency (K23).

### 22.6 Hosting fit and sizes

The pack-build job is a scheduled GitHub Actions job (ADR-0033), not a Cloud Run service. Packs are stored in a GCS bucket in europe-west1. The hub image is published to Artifact Registry in europe-west1. The fleet API stays in the Next.js app. The hub image is a new on-LAN deployable and is recorded in ADR-0034, not ADR-0019 (ADR-0019 remains the accepted FoW project stack). DNS for the pack domain is hosted on Cloudflare, which provides the DNS-01 API needed for hub certificates. The pack domain is packs.\<production-hostname\>, and packs.\<interim-christex-hostname\> until the MoCTI name is in use (OD-5; David still confirms the actual names). The CTO holds custody of the content-signing key, kept as a secret scoped to a protected GitHub Actions release environment, with an offline backup held by the CTO.

Sizes use the scale in §20. Overall L.

Cloud side: pack build, signed manifests and the fleet API — two M slices (HUB-CS-01, HUB-CS-04).

Hub software: the box runtime — L (HUB-CS-02).

PWA changes: discovery, hub origin, signature checks and cloud fallback — M (HUB-CS-03).

Software (the four slices plus lab tests) is Must before W21. The March UAT (W10) minimum is the signed pack pipeline, the PWA alternate origin with cloud fallback, and one reference box in the lab if hardware is available. Rollout to all 16 hubs before W21 depends on hardware procurement and site LAN, DNS and power; those are dependencies only. Until a box is installed and healthy, learners download from the cloud (§19.3).

### 22.7 What this changes in the offline approach

Device-side offline learning in §19 stays the launch path. The hub is an acceleration layer for pack bytes on the local network, not a second app, not an offline assessment server, and not a store of learner data. OFL-02c and OFL-02e gain a preferred pack origin. The outbox, online-only assessments, and the app-shell worker do not change their contracts.

## 23\. Readiness gates and self-hosted target

**Folded in on 2 Dec 2026\. This chapter is the CTO's FoW Platform Readiness and Self-Hosted Target (draft v0.1, 1 Dec 2026), folded into this spec on David's instruction and now archived. Its own section numbers (1 to 5\) and its references to "this document", "Section 2" and "Section 3" mean the parts of this chapter. Scope (what FoW includes) lives in the [FoW Scope and Roadmap v0.5](https://docs.google.com/document/d/1ivASsB4LdOHr61MWo1dIWy9YhuSmCaIV4XI2jeWUO7Q/edit). In v0.10 this chapter's database wording was rewritten for Postgres on Neon in the cloud and PostgreSQL 17 at the DC.**

**How to read this chapter. The body below was checked against the repo on 1 Dec 2026 (branch develop at c65cc0d). David decided OD-1 on 2 Dec 2026: the database is Postgres on Neon in the cloud and PostgreSQL 17 at the DC, through Prisma with @prisma/adapter-pg (§6, §18.1 \#26). ADR-0031, in the Neon PR, supersedes ADR-0005 and ADR-0024 on the engine. The readiness criteria for the database apply as written in §6, §15, and the rewritten rows in this chapter: replication, backups, CI and the DC host use Postgres.**

**Other differences from later chapters, also left in the body as written: this chapter was checked on develop (§4 and §12); it agrees with the rest of this spec on Vercel fra1 and Frankfurt for the cloud app (after-launch Cloud Run workers in europe-west1 are specified in §9, not here); it lists Privy as an outbound dependency, which matches §7; and it predates the 2 Dec 2026 decision to put hub content servers in launch scope (§22). Hub servers do not change the readiness gates in this chapter, except that a hub box is a separate on-LAN deployable. Do not treat a conflict between this chapter and a later chapter as a silent close of an open decision.**

**Changed in v0.6 (2 Dec 2026). Crypto payments are on at launch as an option (§8); R-23 and R-28 were amended in place. Changed in v0.10: this chapter's database wording was rewritten for Postgres, and the section 1 line that said crypto was off for launch was corrected.**

|  |  |
| :---- | :---- |
| Owner | CTO, Christex Foundation |
| Version | 0.1 (draft for review) |
| Date | 1 Dec 2026 |
| For | SLDTP Inception Report (platform readiness) and the FoW tech spec (hosting) |
| Repo checked | `christex-foundation/future-of-work`, branch `develop` at `c65cc0d` (1 Dec 2026, 00:38 GMT) |

### 1\. Scope and fixed decisions

This document defines two things. Section 2 is the readiness checklist that gates cloud go-live and MoCTI data-centre (DC) acceptance. Section 3 is the self-hosted target that MoCTI runs after handover.

These decisions are fixed and are not reopened here:

* FoW runs cloud-first now, on Vercel in Frankfurt (fra1), with Postgres on Neon in aws-eu-central-1 (OD-1, §6, §15).  
* At handover, the MoCTI DC runs the Next.js standalone build in a Docker image on Node 24, behind a reverse proxy. The DC database is PostgreSQL 17\. Redis is optional, per ADR-0022.  
* Cutover to the DC happens in W31 to W33, before DC acceptance in W34. The cloud stays as a hot standby after cutover.  
* Outbound dependencies are Privy, Resend, and Cloudinary. Solana RPC, Jupiter and CoinGecko are dependencies at launch, because crypto payments are on at launch as an option (§8).  
* Christex pays for the cloud during the contract. MoCTI pays from handover.

The cloud and the DC run the same PostgreSQL major version (Neon in the cloud, a compatible PostgreSQL 17 service; PostgreSQL 17 at the DC), because logical replication between them needs the same major version.

### 2\. Platform readiness criteria

Each criterion is pass or fail. The evidence column says how a reviewer checks it. Gate **G1** is cloud go-live. Gate **G2** is DC acceptance in W34. A G1 item also holds at G2 unless the row says otherwise. Evidence is linked from the release checklist, not pasted into the repo. Bringing the current site back into service is not gated by this list. G1 gates the public launch.

#### *2.1 Health and monitoring*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-01 | `GET /healthz` returns 200 with `{"status":"ok","version":"<git sha>"}` when the process is up and a `SELECT 1` on the database returns within 1 second. It returns 503 when the database check fails. It needs no auth, sets `Cache-Control: no-store`, and returns no config or secrets. | `curl -i https://<host>/healthz` on each environment. A test that stops the database and gets 503\. | G1 |
| R-02 | An external uptime check polls `/healthz` every minute from outside the hosting provider. Two consecutive failures alert the FoW tech lead and the CTO. | Alert received in a staged outage. Check config screenshot. | G1 |
| R-03 | At G2, separate uptime checks cover the DC endpoint and the cloud standby endpoint. A standby failure alerts too, because a dead standby is not a standby. | Two checks listed. Alert received for each. | G2 |
| R-04 | Sentry captures server and browser errors in its EU region (`de.sentry.io`). `sendDefaultPii` is false. Request bodies, cookies, and the `Authorization` header are scrubbed. Each event carries the release SHA and `APP_ENV`. | A test error appears in Sentry with the right release and no personal data. | G1 |
| R-05 | An alert fires on a new error type in production and on an error rate above an agreed threshold. | Alert rule exported. One test alert received. | G1 |

#### *2.2 Logs*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-06 | Server logs are one JSON object per line on stdout, with `time`, `level`, `msg`, `requestId`, `route`, and `status`. | Sample log lines from staging. | G1 |
| R-07 | Every request carries a request ID. The app reads `X-Request-ID` from the trusted proxy or creates one, logs it on every line, and returns it in the response header. At G2 the reverse proxy sets the header and its access log carries the same ID. | One request traced from the proxy log to the app log by ID. | G1, G2 |
| R-08 | App logs contain no personal data. Allowed identifiers are the internal user ID and the Privy DID. Banned values are email addresses, phone numbers, names, NIN, wallet private keys, tokens, and request bodies. Client IP addresses appear only in the proxy access log, which is kept for 30 days. | A reviewed list of log call sites. A CI grep for the banned field names in log calls. | G1 |
| R-09 | Log retention is set and written down: 30 days for application logs at the cloud and the DC. | Retention setting per environment. | G2 |

#### *2.3 Data protection and recovery*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-10 | The managed database has daily automated backups with 30-day retention and point-in-time recovery, encrypted at rest. | Provider backup settings. | G1 |
| R-11 | A restore is tested. A backup is restored to a new instance, the app boots against it, and the smoke test in R-27 passes. The time taken is recorded. | Restore log with start time, end time, and smoke test result. | G1 |
| R-12 | The DC runs a nightly pg\_dump (custom format, compressed) that is encrypted before it leaves the database host. The dump is copied to storage outside the DC. WAL archiving is enabled so a restore can meet the RPO in R-14. The decryption key is held by MoCTI, outside the cloud account. In the cloud, Neon Scale provides daily automated backups, 30-day restore history and point-in-time recovery (R-10). | Dump job config. One dump decrypted and restored. | G2 |
| R-13 | A DC restore is tested before W34, and then each quarter. The time taken is recorded. | Restore log. | G2 |
| R-14 | Recovery targets are written down and met in the rehearsal (R-29). Decided, CTO recommendation, accepted by David 2 Dec 2026 (OD-3): RPO 15 minutes and RTO 2 hours for a failover from the DC to the cloud standby, still to be put to MoCTI. These replace the 24-hour RPO and 8-hour RTO in ADR-0004, which assumed nightly dumps only. | Targets agreed by David and MoCTI. Rehearsal timings. | G2 |

#### *2.4 Releases, rollback, and migrations*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-15 | Rollback is documented and tested per environment. On Vercel, roll back to the previous production deployment. At the DC, redeploy the previous image digest. Neither path needs a database down-migration. | Runbook section. One rollback done on staging, with the time recorded. | G1, G2 |
| R-16 | Schema changes go through `prisma migrate deploy` only. A baseline migration exists in `prisma/migrations`. `prisma db push` is not used against any shared database. | `prisma/migrations` in the repo. CI grep for `db push`. | G1 |
| R-17 | CI applies every migration to an empty postgres:17 service and then runs prisma migrate diff \--from-migrations prisma/migrations \--to-schema prisma/schema.prisma \--exit-code. | Green CI job on the release commit. | G1 |
| R-18 | Migrations are additive within a release: expand in one release, contract in the next. A migration that drops or renames a column in use fails review. | Review checklist item. | G1 |
| R-19 | A written data migration plan exists for the live data: the source database, the orphan-row check from ADR-0005, the row counts before and after, and the go or no-go owner. | Plan document. Orphan-check output with every count at 0\. | G1 |

#### *2.5 Security*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-20 | Every response sends `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, a `Permissions-Policy` that denies unused features, `X-Frame-Options: SAMEORIGIN`, and a Content Security Policy that names only live third parties. | `curl -sI` on the home page, an API route, and a static asset, per environment. | G1 |
| R-21 | Rate limits are keyed on the real client IP. On Vercel the app uses `x-vercel-forwarded-for`. At the DC the app trusts the address header only from the reverse proxy, and the proxy overwrites any client-sent value. A request with a forged `X-Forwarded-For` or `X-Real-IP` does not change the rate-limit key. | The forged-header test on a preview and on the DC staging host. | G1, G2 |
| R-22 | Rate-limit behaviour is written down for each mode in ADR-0022: Upstash, in-memory, and Upstash unavailable. At the DC the proxy also applies `limit_req` on the public write and export routes. | ADR-0022 and the proxy config. A burst test that gets 429\. | G2 |
| R-23 | A secrets inventory lists every production secret with its owner, its account owner (Christex or MoCTI), the date of the last rotation, and where it is stored. Secrets for removed integrations (Sumsub, Airtable, Google Sheets sync, Earncognito, ZeroBounce, the Twitter OAuth app) are absent from production. FEEPAYER\_PRIVATE\_KEY, the Solana RPC, Jupiter and CoinGecko keys, and FoW's X and Telegram posting credentials are in the inventory, production only, with a named owner and rotation date (amended in v0.6). Airtable and Earncognito are removed with no stopgap, and payment records are stored in FoW's own database (amended in v0.9). | The inventory. A diff of the production variable names against it. | G1 |
| R-24 | Every key inherited from the upstream or old accounts is rotated before G1. Every key is rotated again at handover, so that Christex staff no longer hold MoCTI production secrets. | Rotation dates in the inventory. | G1, G2 |
| R-25 | The dependency audit job has no unwaived high or critical advisories in production dependencies on the release commit. | CI audit output. Waivers with an expiry date. | G1 |

#### *2.6 Build and cutover*

| ID | Criterion | Evidence | Gate |
| :---- | :---- | :---- | :---- |
| R-26 | CI builds the Docker image from a tagged commit, scans it, and pushes it to a registry by digest. Nobody builds production images on a laptop or on the server. | CI run for the release tag. Image digest in the release notes. Scan output. | G2 |
| R-27 | A scripted smoke test passes after every deploy: `/healthz` returns 200, the home page renders, a Privy login completes, a listing page loads, a Cloudinary image loads, and a test email sends through Resend. | Smoke test output per deploy. | G1 |
| R-28 | The DC host passes a connectivity check: outbound HTTPS to Privy, Resend, Cloudinary, Sentry, the Solana RPC provider, Jupiter and CoinGecko. Crypto is on at launch, so the last three are required (amended in v0.6). DNS resolves. NTP is in sync. | Output of the check script run on the DC host. | G2 |
| R-29 | A full cutover rehearsal runs on a DC staging stack in W31, with a production-sized copy of the database. It covers replication, the switch, the smoke test, and a rollback to the cloud. Each step is timed. G2 passes only when the rehearsal meets R-14. | Rehearsal log with timings and issues found. | G2 |
| R-30 | MoCTI has written agreement to interim cloud hosting, the sub-processor list in OD-6 and §10 (Privy, Resend, Cloudinary, Sentry, PostHog, OpenRouter, Neon, Upstash, Vercel, the Solana RPC provider, Jupiter, CoinGecko, Google Cloud for GCS and Artifact Registry, and Cloudflare DNS), and the cost handover from Christex to MoCTI. That approval goes through David (OD-6, R-30). | Signed letter or email from MoCTI. | G1 for hosting, G2 for cost |

### 3\. Self-hosted target at the MoCTI data centre

#### *3.1 Layout*

The DC runs three services on two hosts. The app host runs the reverse proxy and the app container. The database host runs PostgreSQL 17\. Redis is optional and runs on the app host if used. In the cloud the database is Postgres on Neon (OD-1, §6, §15).

| Part | Choice |
| :---- | :---- |
| App image | Next.js standalone build (`output: 'standalone'`), Node 24 on Debian slim (`node:24-bookworm-slim`), pinned by digest |
| Process | One container. Docker Compose with `restart: unless-stopped`. No Kubernetes. |
| Reverse proxy | Nginx on the host. TLS, HTTP to HTTPS redirect, request IDs, proxy headers, `limit_req`, access logs |
| Database | PostgreSQL 17 on its own host, private network only. In the cloud the database is Postgres on Neon (OD-1, §6, §15). |
| Redis | Optional, per ADR-0022. Redis 7 on the app host, bound to the Docker network, password set |
| Files | None on local disk. Uploads go to Cloudinary. |
| Email | Resend over HTTPS |

#### *3.2 Image*

The image is built in CI only (R-26). It follows these rules:

* Use a multi-stage build. The build stage runs `pnpm install --frozen-lockfile`, `prisma generate`, and `next build`. The run stage copies only `.next/standalone`, `.next/static`, `public`, and the generated Prisma client.  
* Run as the non-root `node` user, with a read-only root filesystem. Mount `tmpfs` on `/tmp` and on `.next/cache`.  
* Start with `node server.js`, with `HOSTNAME=0.0.0.0` and `PORT=3000`. Add a Docker `HEALTHCHECK` that calls `/healthz`.  
* Put no secrets in the image. `NEXT_PUBLIC_*` values are baked in at build time, so the image is built per environment. That matches ADR-0021: each environment runs its own `next build`.  
* Build a second, small target named `migrate`. It holds the Prisma CLI and `prisma/migrations`, and its only command is `prisma migrate deploy`. The standalone output does not include the Prisma CLI.  
* Tag the image with the git SHA and the release tag. Deploy by digest.

#### *3.3 Runtime*

* The app listens on `127.0.0.1:3000` on the host. Only Nginx can reach it.  
* Set `NODE_ENV=production` and `APP_ENV=production`. `src/lib/env.ts` refuses to boot without `APP_ENV` and `NEXT_PUBLIC_SITE_URL`.  
* Set container memory to 2 GB and `NODE_OPTIONS=--max-old-space-size=1536`.  
* Send logs to stdout as JSON (R-06). Docker's `local` log driver rotates them. MoCTI ships them to its log store if it has one.  
* Calls to `waitUntil` from `@vercel/functions` do nothing off Vercel. The promise still runs to completion in the long-lived Node process. No change is needed, but an error in that promise must be caught and logged.  
* In-memory rate limits and locks are per process (ADR-0022). The DC runs one app container. A second container needs Redis first.

#### *3.4 Reverse proxy*

Nginx does the following:

* Terminate TLS 1.2 and 1.3. Get the certificate before cutover. Use MoCTI's certificate or a Let's Encrypt DNS-01 challenge, because the HTTP-01 challenge fails while DNS still points at Vercel.  
* Redirect HTTP to HTTPS. Send the HSTS header from R-20.  
* Set `X-Request-ID $request_id` and log `$request_id` in the access log.  
* Overwrite the client address headers: `proxy_set_header X-Real-IP $remote_addr` and `proxy_set_header X-Forwarded-For $remote_addr`. Never append the client-sent value.  
* Apply `limit_req` on public write and export routes, as ADR-0013 lists. This limit is in addition to the limits in the app.  
* Set `client_max_body_size` to the largest upload the app accepts.  
* Serve `/_next/static/` with `Cache-Control: public, max-age=31536000, immutable`.
* Serve `/api/*` with `Cache-Control: private, no-store` unless the path is on `PUBLIC_API_CACHE_PREFIXES` in `src/lib/cache-control.ts` (ADR-0045).

**Code change needed before G2.** `src/lib/client-ip.ts` reads `x-real-ip` only when `VERCEL=1`. Off Vercel, Pages routes use the socket address, which is Nginx, so every user shares one limit. App Router routes have no socket address and use the key `unknown`. ADR-0022 says that hosting off Vercel needs trusted-proxy configuration first. The fix is an opt-in setting, for example `TRUSTED_PROXY=1`, that makes the app read `X-Real-IP` set by Nginx. R-21 tests it.

#### *3.5 Database and Redis*

* Run PostgreSQL 17 on a dedicated host with no public address. Allow port 5432 only from the app host and the replication peer.  
* Settings: wal\_level=logical, SSL required, shared\_buffers at about 25% of RAM, a named replication slot for the cloud standby after cutover, and WAL kept long enough to meet the RPO in R-14.  
* Create an app role that holds only grants and cannot log in, a login role, a replication role and a backup role.  
* Require TLS for the app and replication connections (sslmode=require in the connection string). Prisma connects through @prisma/adapter-pg.  
* Redis is optional. Without it, the in-memory fallback from ADR-0022 runs. The app talks to Redis through `@upstash/redis`, which uses HTTPS, not the Redis protocol. A self-hosted Redis therefore needs an Upstash-compatible HTTP adapter in front of it, or a change to `src/lib/redis.ts`. Decide which before Redis is added at the DC.

#### *3.6 Environment and secrets*

* Keep runtime variables in `/etc/sldtp/app.env`, owned by root with mode `0600`. Compose reads it with `env_file`. The file is never in the image, the repo, or a backup that leaves the DC unencrypted.  
* Keep the build-time `NEXT_PUBLIC_*` values in the CI environment for the DC build.  
* Every variable in the file appears in the secrets inventory (R-23). Variables for removed integrations are not set.  
* At handover, MoCTI takes ownership of the production accounts or receives new ones, and every secret is rotated (R-24). The Privy, Resend, and Cloudinary account transfer is part of the handover plan.

#### *3.7 Database move and switch*

The move uses the same engine on both sides: a dump to seed the DC, then live replication, then a short write freeze for the switch.

1. **W29. Confirm that Neon can publish logical replication over TLS to an external PostgreSQL 17 subscriber, and that Neon can later act as a subscriber of the DC. This is already implied by the OD-1 choice (§6, §15).**  
2. **W30. Seed the DC. Take a consistent pg\_dump from Neon and load it on the DC PostgreSQL 17 host. Create the publication on Neon and the subscription on the DC.**  
3. **W30. Start logical replication on the DC. Watch lag until it stays at 0\.**  
4. **W31.** Run the cutover rehearsal (R-29) on DC staging.  
5. **48 hours before the switch.** Lower the DNS TTL for the site hostname to 60 seconds.  
6. **Switch, in a short window.**  
   1. Put the Vercel deployment into maintenance mode, so it returns a maintenance page and takes no writes.  
   2. Revoke write access on Neon (ALTER DATABASE ... SET default\_transaction\_read\_only \= on, and end open sessions).  
   3. Wait until the DC subscription has applied everything. Compare row counts on every table and the newest AuditLog.at. Sync every sequence on the DC to the cloud's last\_value (F4).  
   4. Drop the subscription on the DC. The DC is now writable.  
   5. Run `prisma migrate deploy` from the `migrate` image. Expect no pending migrations.  
   6. Start the DC app and run the smoke test (R-27) against the DC through a hosts-file override.  
   7. Point DNS at the DC.  
7. **After the switch. Create a publication on the DC and a subscription on Neon. The cloud is now the hot standby. Keep the Vercel deployment in maintenance mode while Neon is a subscriber, because a subscriber takes no writes.**

The DC must accept replication connections from the cloud provider's address range, or both sites must join a site-to-site VPN. MoCTI's network team confirms this before W30.

#### *3.8 Rollback to the cloud*

The rollback works the same way before and after DC acceptance:

1. Put the DC app into maintenance mode, or stop it if the DC is down.  
2. If the DC database is reachable, set default\_transaction\_read\_only \= on and wait until the Neon subscription has applied everything, then sync sequences on Neon (F4). If the DC is down, accept the data loss up to the replica lag, which R-14 limits.  
3. Drop the subscription on Neon and make Neon writable.  
4. Take the Vercel deployment out of maintenance mode and run the smoke test.  
5. Point DNS back at Vercel.  
6. When the DC is healthy again, reseed it from the cloud (steps 2 and 3 of section 3.7). Then switch again by the same procedure.

#### *3.9 Minimum server sizing*

These numbers are a floor for launch-year load, not a measured result. The tech lead checks them against the cloud database and Vercel usage after a month of production traffic, and before MoCTI orders hardware.

| Host | vCPU | RAM | Disk | Notes |
| :---- | :---- | :---- | :---- | :---- |
| App host | 4 | 8 GB | 80 GB SSD | Runs Nginx, the app container, and optional Redis. Images are built in CI, not here. |
| Database host | 4 | 16 GB | 200 GB SSD, at least 3,000 IOPS | Disk is about 10 times the current data size, to hold binary logs and a local dump. |
| Backup storage | n/a | n/a | 3 times the database size | Off the database host. Holds 30 days of encrypted dumps. |
| DC staging | 2 | 4 GB per host | 50 GB SSD | App and database for the W31 rehearsal. It can be one host. |

Network floor: 100 Mbit/s symmetric with a public IPv4 address, outbound HTTPS to the dependencies in R-28, and inbound 443\. The two production hosts run Ubuntu 24.04 LTS or the equivalent MoCTI standard, with Docker Engine and Compose v2.

### 4\. Open items for David and MoCTI

| Item | Owner | Needed by |
| :---- | :---- | :---- |
| Closed in v0.10. The database vendor is Neon (OD-1, decided 2 Dec 2026). | CTO | Now. The live site is down until it is set. |
| Agree RPO and RTO with MoCTI (decided recommendation: 15 minutes and 2 hours; OD-3) | David, then MoCTI | Inception Report |
| Agree Sentry (EU) as a sub-processor | David, then MoCTI | G1 |
| Confirm the DC network path for replication: allowlist or VPN | MoCTI network team | W29 |
| Decide account ownership at handover: transfer or new accounts for Privy, Resend, Cloudinary | David | W30 |

### 5\. Change log

| Date | Version | Change |
| :---- | :---- | :---- |
| 1 Dec 2026 | 0.1 | First draft: readiness criteria and the self-hosted target. |

## Change log

| Date | Version | Change |
| :---- | :---- | :---- |
| 3 Dec 2026 | 0.13 | CTO clarifications, 3 Dec 2026\. §14: "first load" means eager (non-deferred) JavaScript per route; budget is 200 KB gzipped eager JavaScript per route and 500 KB gzipped total JavaScript per route (D1 in the R0 exit bar). §21: notifications live at src/sldtp/platform/notifications. §3.3: six modules, no jobs module; the job board stays a feature. §5: Learn data mapping (Stage \= Course.stage, Module \= Lesson.section, Programme and Track are labels, not tables); Quiz.kind is a new field to add, not an existing column. Decisions 45 to 48\. |
| 2 Dec 2026 | 0.12 | David decisions C4, C5, C6, Q5, 2 Dec 2026\. C4: course Q\&A is answered and moderated by course authors (admins) by default; an admin can add a hub trainer or business expert per course; standing rule, the admin adds each hub's District Hub Trainer to the courses that hub's cohort takes; no new role; closes Q11 / GAP-06. C5: MoCTI UAT scripts cover the learning journeys plus the job journeys J3 to J7, J13, J17 and J29; crypto, referrals, credits and agents are out of the scripts; UAT runs on production with synthetic accounts (decision 39). C6: hub training records with a lawful basis are imported into the 24-month history in R3 if MoCTI supplies the records and the lawful basis before R3 sizing (through David only); otherwise history starts at go-live for that hub; FND-01 covers only the interim MySQL and pilot data, not hub training records. Q5: the full learning path (placement tests, assessments, certificates) is open to everyone; non-cohort users are reported separately from the 1,500-person cohort in MoCTI reports. The stale line in decision 24 requiring roadmap PLT-09 and PLR-03 to change is removed (done). |
| 2 Dec 2026 | 0.11 | CTO decisions on tech lead change request 1, 2 Dec 2026\. PracticeResult and ProgressEventReceipt are deferred from the PR 7 baseline (ADR-0032) and added later; docs/data-model-final.md has 41 tables (the 40-table prototype plus Payment). The Neon PR keeps relationMode prisma; PR 7 switches to real foreign keys in 0000\_baseline, with indexes. A MoCTI viewer role is added (section 2, ADR-0006): read-only, aggregate and programme data only, no personal data, sessions audit-logged, admin-created. The k6 300-user test is an R1/G1 gate; the J26 low-bandwidth budget is in section 14\. Payment.recordedBy is the business member or admin who records the payment, with the role stored; business members can record only payments on their own business's submissions; a crypto payout row is written only after on-chain confirmation, with the transaction hash; admin corrections are audit-logged, not edited in place. Training opportunities are courses with eligibility (CAT-05), not an Opportunity.kind. Synthetic UAT accounts are tagged at creation; their domain data is purged after UAT; their audit rows are kept, flagged as synthetic, and excluded from reports. |
| 2 Dec 2026 | 0.10 | CTO decisions on tech lead change request, 2 Dec 2026\. ADR-0029 to ADR-0036 reserved (hub image ADR-0034, Neon ADR-0031). Crypto stays on at launch as an option; roadmap PLT-09 and PLR-03 must change to match, and it lands in R1 before G1. Lane H launch infrastructure: pack build is a scheduled GitHub Actions job (ADR-0033), packs in a GCS bucket in europe-west1, hub images in Artifact Registry in europe-west1, Cloudflare DNS for the pack domain and DNS-01 certificates, content-signing key in the CTO's custody. §16 gains an accounts batch for David to approve, with pre-G1 items marked needed for R1. Roadmap items without a spec section follow the slice-PR design-note rule; the baseline stays at the 40 kept tables plus Payment. Cleanup PR 5 only writes Earncognito-replacement rows; the admin queues (F-21, F-29, F-39) are a deliverable before G1 (R1). Payment records go in a new Payment table (ADR-0030). R-12, R-17 and §23 sections 3.1, 3.5, 3.7 and 3.8 rewritten for Postgres; remaining database wording in §23 now matches that. OD-3 to OD-8, OD-11, OD-12 and the remaining Proposed tags marked decided on the CTO's recommendations; OD-5 (actual domain names) and OD-6 / R-30 (MoCTI written approval, through David) still need David to complete those actions. Release boundaries R0 to R6 recorded. March UAT runs on production with synthetic test accounts that are purged afterwards; staging remains the rehearsal environment. The spec now points at Scope and Roadmap v0.5. Release Roadmap v0.1 and Build Plan v0.2 are drafts pending approval. Learning-journey references in §12 and §19.11 are J14–J16; J1–J13 are the cleanup journeys. |
| 2 Dec 2026 | 0.9 | David agreed the spec on 2 Dec 2026 (17:46) and accepted every open CTO recommendation. Q1 to Q12 are confirmed one by one. Removed public URLs redirect where a kept page replaces them and return 404 otherwise. Nothing is carried over from the interim MySQL database (FND-01), which closes OD-10. Biome and Postgres snake\_case naming are adopted. David made two changes. Earncognito is removed entirely with no stopgap, and its callers write to our database and feed the in-app admin queues (F-21, F-29, F-39). Recording payments (F-50) moves into launch scope: when a business marks a winner paid, the record is stored in our database in place of the Airtable copy, and Airtable is removed. Status set to Agreed by David. Updated the header, §3.3, §4, §6.1, §6.4, §8, §16, §17 (K1, K5), §18.1 (decision 25, new decisions 27 to 32), §18.2 (OD-10 closed, Q list) and R-23 in §23. Inline Q tags now read Decided, David, 2 Dec 2026, Qn. |
| 2 Dec 2026 | 0.8 | David decided OD-1 on 2 Dec 2026 (17:35): move to Postgres on Neon during the keep-list cleanup. Prisma uses @prisma/adapter-pg, the app uses Neon's pooled connection string (DATABASE\_URL), and migrations use the direct one (DATABASE\_URL\_UNPOOLED). The move is its own PR after the removal PRs and before the fresh baseline (FND-09). Updated §3, §4, §6 (6.1, 6.2, 6.3, 6.4, 6.9, 6.10, 6.11), §9, §12, §15, §16, §17 (K-row on the Inception Report), §18.1 (decision 26\) and §18.2 (OD-1 closed). §23 lead-in rewritten, and every §23 line that names MySQL as the database is marked superseded. ADR-0005 and ADR-0024 are superseded on the engine by a new ADR in the Neon PR. |
| 2 Dec 2026 | 0.7 | Open questions Q1, Q2 and Q4 to Q12 are now decisions. David said on 2 Dec 2026 at 17:16 that anything he left unmarked or unchanged means he agreed with the CTO suggestion. Every inline tag that marked an assumption now reads Decided 2 Dec 2026, Qn, and §18.2 lists the decisions. OD-1 stays Proposed: Q9 asked only for the re-measure, which v0.6 did. The Questions tab of Feature Decisions v0.3 records each answer. §3.3 and §4 now give the refined cleanup counts from the FoW Cleanup Plan v0.1: 219 code files removed and 1,010 kept at e1c7be9. |
| 2 Dec 2026 | 0.6 | Applies FoW Feature Decisions v0.3, which David locked on 2 Dec 2026\. Roles: LEARNER and EMPLOYER dropped, ADMIN kept, hub and course staff become permissions, agent API keys are access that is not a person (§2). No learner profile. The optional SLDTP cohort record (CohortMember) holds hub, district, age band and the consent-gated fields, and all hub-side features read from it (§5). The data model is the kept Earn schema plus learning and new tables: 40 tables and 65 foreign keys, with Earn's Sponsors, Bounties and Submission in place of Employer, Opportunity and Application (§5). The strip becomes the keep-list cleanup (FND-09) with a fresh baseline for the kept tables (§3.3). Crypto, rankings, Pro, own-channel posting and PostHog surveys are in launch scope (§8, §16). The fee-payer key joins the secrets inventory. R-23 and R-28 amended, the rest of §23 stays as-built. OD-1 re-measured at e1c7be9 and re-sized to M, with storage and compute re-estimated (§6, A.11, A.12). Open questions Q1, Q2 and Q4 to Q12 follow the CTO suggestion, marked as assumptions until v0.7 (§18.2). New risks K25 to K28 and decisions 22 to 25\. |
| 2 Dec 2026 | 0.5 | Reconciles the folded-in readiness chapter (§23) with OD-1, which stays open: a lead-in note now marks §23 as the as-built repo state of 1 Dec 2026, and no other chapter presents MySQL or Postgres as decided. Launch and after-launch scope tables in §1.2 and §1.3 are replaced by a pointer to the FoW Scope and Roadmap v0.4, which is the single source for what is in or out of scope and when. §1.4 becomes a pointer to architectural constraints, not a second copy. Item IDs and lanes G and H still resolve in §20 and in the Scope and Roadmap. OD-1 stays open. |
| 2 Dec 2026 | 0.4 | Readiness and self-hosted target folded in by Delivery Lead on David's instruction; no technical content changed |
| 2 Dec 2026 | 0.3 | David's decision, 2 Dec 2026, relayed by the Delivery Lead: hub content servers are back in launch scope. Each hub syncs the latest signed content packs when it has a connection, learners download at the hub and continue offline, and content can be updated remotely. New §22, §19.12, §20.7 and lane H. Updated §1.2, §3.2, §17 (K22 to K24), §18.1 (decision 21\) and §19.2. Software is Must before W21; rollout to the 16 hubs depends on hardware and site readiness. Graded attempts stay online only, and no learner personal data is stored on the hub. OD-1 stays open. |
| 1 Dec 2026 | 0.2 | David's SRD gap decisions, 1 Dec 2026, relayed by the Delivery Lead: per-course Q\&A (GAP-06, M), TipTap editor (GAP-07, M) and timed tests (GAP-08, S) before W21; SCORM and xAPI after launch; LTI only when a partner is named; the installable PWA replaces a native or Play app (OFL-01d); graded assessments stay online only. New §20.6 and lane G. Updated §1.2, §1.3, §1.4 and §20.4. OD-1 stays open. |
| 1 Dec 2026 | 0.2 | Decided by David 1 Dec 2026: OD-2 closed (no question to MoCTI; David is the liaison and MoCTI's servers are configured to what the project needs, so PostgreSQL at the DC is fine if chosen), OD-14 turned into an internal list David holds as liaison, and email stays on Resend until MoCTI provisions its mail server, behind an email provider interface. Updated §4, §6.9, §8, §17 (K8, K17, K18), §18.1 (decisions 19 and 20), §18.2 (OD-2 closed, OD-14) and §21. OD-1 stays open |
| 1 Dec 2026 | 0.2 | OD-13 closed, decided by David 1 Dec 2026, relayed by Delivery Lead: synced offline lesson completions count towards unlocking an assessment, and an expired attempt counts unless a hub manager voids it (for example after a power cut). Updated §18.1 (decision 18), §18.2 (OD-13 closed), §19.5 and §19.6 |
| 1 Dec 2026 | 0.2 | SMS templates are English-only at launch, decided by David 30 Nov 2026, relayed by Delivery Lead; Krio is reviewed after the early cohorts. Updated §21.5, §20.5 (GAP-09c) and K19 (closed for launch). The template layer keeps per-locale entries so more languages can be added later |
| 1 Dec 2026 | 0.2 | OD-9 closed: offline learning in launch scope, decided by David 1 Dec 2026, relayed by Delivery Lead. Then folded in David's further decisions of 1 Dec, relayed by Delivery Lead (skills scope v0.3, D20 to D22): practice quizzes offline, assessments including the Stage 3 portfolio and certificates online-only, OFL-07 dropped, ADR-0011 amended in the spec (repo change to the tech lead), one email sign-in with no phone sign-in, SMS through the MoCTI gateway. New §19 (offline architecture), §20 (re-plan with skills scope IDs and fresh sizes) and §21 (SMS). §0, §1.2, §1.3, §7 and §8 updated for these decisions. §17 adds K9 to K21. §18 adds decisions 14 to 17 and OD-12 to OD-14. Appendix A.10 added. Cross-references updated. Nothing else changed; OD-1 stays open |
| 1 Dec 2026 | 0.1 | First full draft. Scope, architecture, stack alignment, the database decision with evidence (OD-1), integrations, environments, security, observability, CI/CD, licence, performance, DC handover, and the accounts and keys plan |

[image1]: spec/image1.png

[image2]: spec/image2.png

[image3]: spec/image3.png

[image4]: spec/image4.png

[image5]: spec/image5.png

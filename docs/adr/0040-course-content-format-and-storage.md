<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# ADR-0040: Course content as imported Markdown and JSON packages, stored as database rows

- Status: Proposed
- Review: Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Date: 2026-12-07
- Deciders: CTO, tech lead
- Supersedes: the course-content part of ADR-0015 (content as Markdown in a content folder imported by script). ADR-0015's decision text is not edited; its employer-text part stays as it is.
- Relates to: ADR-0015, ADR-0011 (offline), ADR-0033 (signed packs, reserved), ADR-0041, ADR-0042; spec §19.3, §19.8, §22
- Serves: COU-01, COU-03, COU-04, COU-06, COU-07, QUZ-05, STG-01, LOC-03, OFL-02a, OFL-02b, OFL-02e, HUB-CS-01

## Context and problem statement

The content team delivers courses as Markdown, JSON, MP4 masters and WebVTT captions. They must load them without engineers (COU-06), and there is no in-app editor in R1 (D5). Offline learners download per-lesson bundles (OFL-02b). Hub content servers serve signed, content-addressed packs built from those bundles (HUB-CS-01). The admin rich-text editor (GAP-07) arrives in R2. Where does content live, in what format, and how is it versioned?

## Decision drivers

- Content team works without engineers or database access
- One runtime source for online pages, offline bundles and hub packs
- Change detection per lesson, so learners re-download as little as possible
- No executable content: CSP without `unsafe-inline` (ADR-0039)
- The repo is public, and licensed course material may not belong in it
- GAP-07 can later edit the same store

## Considered options

1. **MDX or Markdown files in the app repo**, built into pages. Every content change needs a deploy. MDX executes code. Licensed material would sit in a public repo.
2. **Database rows, loaded by importing a JSON course package** (Markdown bodies inline), with media in the object store by key. Bundles and packs are built from the rows.
3. **Signed content packs as the runtime source**: the app reads packs, not rows. This couples the online path to the pack pipeline and makes GAP-07 edits rebuild packs.

## Decision outcome

Option 2.

- **Package format v1.** One JSON document per course, at most 2 MB, validated with zod:
  - `course`: slug, title, summary, stage, track?, level, locale, skills (slugs).
  - `lessons[]`: slug, section (required, non-empty), title, kind, `bodyMd`, `mediaKey?`, captions, durationSec, downloadable.
  - `quizzes[]`: slug, kind, passMark, maxAttempts, timeLimitSec, placementCuts, and questions with key, prompt, choices, correct, remediationLesson.
  
  A local packer script with no secrets (`scripts/learn/pack-course.mjs`) builds the document from a folder of `.md` files and a `course.yaml`. The content source lives outside this repo.
- **Import** goes through an admin route with step-up (`POST /api/admin/learn/import`). A dry run returns a diff first. Apply then runs one transaction:
  - upsert by slug and key;
  - archive lessons and questions that are missing from the package;
  - recompute each lesson's `contentHash` (SHA-256 over body, media keys and renditions);
  - bump `Course.version` if any lesson or practice quiz changed;
  - audit rows for `published`, `version` and `archived_at` come from the database trigger (P1), with the admin as actor.
- **Import checks.** Import rejects a package if:
  - a lesson has no `section`, or one that is empty after trim;
  - a PLACEMENT or STAGE quiz has no `timeLimitSec`, or one outside 60 s to 4 h;
  - a practice question duplicates a graded one: its normalised prompt and choice set match a PLACEMENT or STAGE question.
- **Content changes never re-lock.** Adding, archiving or versioning a lesson must not delete or update a `stage_unlock` row, and must not undo a pass, a stage completion or a certificate (ADR-0042).
- **Markdown in, sanitised HTML out.** Lesson bodies are stored as Markdown.
  - The server renders them with the existing `marked` and DOMPurify, strips raw HTML, and allows no MDX or embeds.
  - The lesson page and the offline bundle carry that sanitised HTML.
  - The learner app ships no Markdown parser, which keeps it inside the 200 KB eager-JS budget.
- **Media** is stored as provider-neutral keys plus renditions with byte sizes (`audio`, `p240`, `p360`). URLs come from the `platform` media helper.
  - **Who writes renditions:** the packer script makes them with ffmpeg and records their byte sizes in the package. The packer is the only path that writes rendition sizes; import stores them.
  - **Hosting (CTO ruling):** the intended host is the hub content server bucket. Cloudinary is the fallback until that bucket is confirmed. Dropping Cloudinary streaming from spec §19.3 needs a change request.
- **Bundles and packs are derived.** `GET /api/learn/bundle/:slug` builds the lesson bundle from rows (ADR-0041).
  - Lessons marked `downloadable = false` are left out.
  - PRACTICE quizzes carry a `contentHash`, and `/versions` lists it, so practice changes are fetched.
  - HUB-CS-01 signs the same bundles under ADR-0033. Stage and placement questions never enter either.

### Consequences

- Good: content changes need no deploy. One store serves online, offline and hub. GAP-07 edits the same rows. Per-lesson hashes keep re-downloads small.
- Good: nothing executable or licensed enters the public repo.
- Bad: a packer step for the content team, and an admin import page to build and secure (step-up, size cap, audit).
- Bad: content history is the last package plus the audit log, not git. The content source keeps its own history.

### Confirmation

- Unit tests: a package round-trips; a lesson with no section, a duplicated graded question and a missing or out-of-range time limit are rejected; a non-downloadable lesson is absent from the bundle; a practice change moves the practice hash; a re-import with no changes keeps `version`; one changed lesson bumps `version` and changes only that lesson's hash; removed lessons are archived, not deleted.
- An API test proves no PLACEMENT or STAGE question appears in any bundle.
- COU-07: the pilot course imports and renders on the device matrix.

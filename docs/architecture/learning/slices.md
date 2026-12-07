<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# R1 learning work in PR-sized slices

- Status: Proposed. Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Rule: each slice is one PR, about 400 hand-written lines or fewer (generated SQL, lockfile and formatter output excluded), with a Conventional Commit title. The line figures below are rough estimates to show each slice fits.
- Code starts after R0 sign-off. Only L0 (docs) can merge before then.
- Slice ids: L for server and UI work, F for the offline client, T for end-to-end tests, U for UAT data, E for evidence. F ids are not the journey ids O1–O12.
- "R0" means the slice can start when R0 signs off. "PR 19" means it needs R0 plan PR 19 (Serwist offline shell) merged.
- Security-sensitive label: every slice that adds a route, a grant, a trigger, an auth check or a public endpoint (marked [sec]).
- Every staff data function gets a hub-scope refusal test in the slice that adds it (CTO item 8).

## 1. Prerequisites owned by other modules (not learning slices)

| Id | What | Owner | Needed by |
| --- | --- | --- | --- |
| P1 | `AuditLog` table, NOLOGIN app role, reporting role, INSERT-only grant, real-role database test, the audit trigger function (`SECURITY DEFINER`, pinned `search_path`, actor from `SET LOCAL app.actor_id`, fails closed if unset) and the `withActor` helper (AUT-08 part) [sec] | platform | L1 onward: the learning triggers in L1 and L2 attach to it |
| P2 | `Hub`, `HubStaff`, `CohortMember` tables and `requireHubStaff(hubId)` (HUB-01 to HUB-03 schema part) [sec] | hubs | L11, L12, L13, L18 |
| P3 | Auth facade (`requireUser`, `requireAdmin`, step-up) exposing `sessionId` in the context [sec] | auth | every learning route |
| P5 | Media hosting (Q9 ruling: provider-neutral `media_key` plus renditions; intended host the hub content server bucket, Cloudinary as fallback until it is confirmed; a change request to drop Cloudinary streaming from spec §19.3) and the `platform` media key-to-URL helper | platform | L20 waits on it; L7 and F6 stub it |

## 2. Slices in dependency order

**Schema queue.** P1 → L1 → L2 → P2 run as one ordered queue with one owner. They all touch `schema.prisma` and the migrations folder, so nothing else changes the schema while one is open. Rate limits use the existing shared Upstash store, so there is no separate prerequisite slice for it.

| Slice | Title (Conventional Commit) | Items | Journey | Spec | ADR | Tests | Depends on | Start | Est. lines |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L0 | `docs(learning): R1 schema proposal, ADRs 0040–0043, contracts and slices` | design for all items below | J14–J16 | §5, §19 | 0040–0043 | ADR index check | CTO review | now (docs only) | docs |
| L1 [sec] | `feat(db): add learning content, enrolment and progress tables` | COU-01, STG-01, SKL-01 (tables) | J14 | §5 | 0040, 0041 | db: FKs, lower-case slug and track CHECKs, role grants, course audit trigger; migration guard passes | P1 | R0 | ~220 |
| L2 [sec] | `feat(db): add attempt, sync, certificate, portfolio and stage-unlock tables` | QUZ-01, OFL-03b, OFL-04, CRT-01, STG-03 (unlock table), STG-04 stub, STG-05 (tables) | J14–J16 | §5, §19.5 | 0041–0043 | db: each hand-written partial unique and CHECK exists (Prisma 7.10.1 ignores them in `migrate diff`), including non-empty `lesson.section`; time limit 60 s to 4 h; extra time 0 to 50; no DELETE on evidence; app role cannot UPDATE or DELETE `stage_unlock`; each audit trigger writes one row and fails without `app.actor_id` | L1 | R0 | ~280 |
| L2b [sec] | `feat(learning): learner lock, stage unlock and stage completion core` | STG-02, STG-03, QUZ-04 (completion), CRT-01 (issue), COU-05 (completion) | J14, J16 | §19.6 | 0042, 0043 | `learner_programme` created on first enrolment or placement; `completeStageIfReady` and `stage_unlock` insert under `SELECT … FOR UPDATE`; unlock is every module complete (`ceil(0.8 × live lessons)`, Stage 3 is track only) written once; adding a live lesson to an already complete module does not re-lock, refuse Start, or undo a pass, a stage completion or a certificate; certificate issued once, including for a learner placed into Stage 3; two-connection test: summative pass and portfolio PASS together give one completion and one certificate | L2 | R0 | ~320 |
| L3 [sec] | `feat(learning): import course packages from the admin area` | COU-06, QUZ-05, COU-01 | J14 | §19.8 | 0040 | unit: package schema, diff, version bump, archive-not-delete, contentHash, practice hash, rejects a lesson with no section, rejects practice questions that duplicate graded ones, rejects a graded quiz without a time limit; import of a new lesson into an already unlocked stage leaves `stage_unlock` and does not undo a pass, a stage completion or a certificate; API: admin + step-up only | L1, P1, P3 | R0 | ~380 |
| L4 [sec] | `feat(learning): catalogue, course page, My courses and enrolment` | COU-02, STG-01 | J14 | §19.2 | 0040 | API: public catalogue hides drafts; an agent key is treated as anonymous on the two catalogue reads; enrol idempotent and creates the programme row; 404 with flag off; both public routes in the inventory | L1, P3 | R0 | ~350 |
| L5 [sec] | `feat(learning): idempotent progress sync and learner snapshot` | OFL-03b, COU-05 (record) | J15 O3 | §19.5 | 0041 | API: replay; another user's receipt id rejected; replay after the purge is `duplicate`; all-user bounded purge; wrong learner; clamp; archived lesson ignored; rate limit | L2, P3 | R0 | ~320 |
| L6 | `feat(learning): lesson page with progress and resume` | COU-03, COU-05 | J14 | §19.2 | 0040, 0041 | unit: server-side sanitised HTML; a11y: keyboard, captions | L4, L5 | R0 | ~350 |
| L7 [sec] | `feat(learning): lesson bundle and versions API` | OFL-02b | J15 O1 | §19.3, §19.8 | 0040, 0041 | API: no graded content in any bundle; non-downloadable lessons absent; sanitised HTML only; practice hash in `/versions`; enrolled only; bundleFormat | L3, P5 (stub) | R0 | ~250 |
| L8 [sec] | `feat(learning): online assessment start, autosave, submit and expiry` | QUZ-03, GAP-08 (server), OFL-05b (server) | J14, J15 O4–O5 | §19.6 | 0042 | API: no keys served; served order shuffled and stored; `SESSION_MISMATCH` for another session; concurrent Start with `23505` returns the live attempt; autosave compare-and-set; double submit keeps the first result; expiry finalised on read as EXPIRED_SCORED from saved answers; late submit in grace wins once; two-connection test: submit racing an expiry read; attempt limit (QUZ-06) | L2b, P3 | after L2b | ~400 |
| L9 [sec] | `feat(learning): placement, skills and remediation` | QUZ-04, SKL-01 | J14 | §19.6 | 0042 | unit + API: placement only with no STAGE attempt and no completion, at most once; a failed Stage 1 cannot be skipped by placement; PLACED rows; skills only for passed stages; practice never counts; two-connection test: concurrent placement and stage Start | L8 | after L8 | ~280 |
| L10 | `feat(learning): assessment and quiz UI with countdown and autosave` | QUZ-02, GAP-08 (UI), OFL-05b (block UI) | J14, J15 O4 | §19.6 | 0042 | unit: countdown from the server offset; autosave on change while online; a11y: keyboard; offline block renders | L8, L9 | after L9 | ~380 |
| L11 [sec] | `feat(hubs): void expired attempts and set track and extra time` | D23 void, STG-01 track, GAP-08 extra time, HUB-03 action | J14, J19 | §2, §19.6 | 0042 | API: hub scope refused in the data layer; admin for non-cohort; only EXPIRED_SCORED voidable (compare-and-set); extra time 0 to 50; track refused once locked; audit rows from triggers | L8, P1, P2 | after L8 | ~260 |
| L11b [sec] | `feat(learning): learner track choice` | STG-01 | J14 | §19.6 | 0042 | API: lower-case known track only; only after Stage 2 completes; refused once locked by the first Stage 3 attempt; audit row from the trigger | L2b, P3 | after L2b | ~120 |
| L12 [sec] | `feat(hubs): cohort enrolment into a course` | CAT-03 | J14, J20 | §2, §5 | 0042 | API: only own-hub learners (data-layer refusal test), batch limit, audit, idempotent | L4, P1, P2 | after P2 | ~220 |
| L13 [sec] | `feat(learning): Stage 3 portfolio stub` | STG-04 stub | J16 | §19.6 | 0042, 0043 | API: live session only; resubmission after FAIL as a new row; mark is compare-and-set; hub-scope refusal; two-connection test: portfolio PASS racing a summative pass | L2b, P2 | after L2b | ~280 |
| L14 [sec] | `feat(learning): printable certificate page and public verify page` | CRT-02, CRT-03 | J16 | §19.6 | 0043 | API: allowed fields only; QR as inline SVG (`lean-qr` or `qrcode-generator`, `deps-approved`); same "not found" for unknown and malformed; revoked or erased shows "not valid" with configured wording; rate limit; no-store; verify reachable whatever the learning flag | L2b | after L2b | ~280 |
| L15 [sec] | `feat(admin): revoke and reissue certificates` | CRT-04, CRT-05 | J16 | §2 | 0043 | API: admin + step-up; compare-and-set so a second revoke changes nothing; reissue on the same row; audit rows from triggers; erasure revokes and sets the placeholder | L2b, P1 | after L2b | ~170 |
| L16 | `feat(learning): DigComp pre and post self-assessment` | STG-05 | J14 | — (Scope row) | 0042 | unit: level mapping; API: one row per phase | L2, P3 | R0 | ~200 |
| L17 [sec] | `feat(learning): learning record on the profile and the applicant view` | ACC-04 (learning part), S2J-03 | J14, J16 | §2 | 0043 | API: `getLearningRecord(ctx)`; a business without a real application from the learner gets `NOT_FOUND`, checked in the data layer | L2b, L14 | after L14 | ~250 |
| L18 | `feat(jobs): weight verified skills in matching` | OPP-06 | — (jobs) | §2 | — | unit: COURSE > HUB_ENDORSED > SELF, reasons shown | L9 | after L9 | ~200 |
| L19 [sec] | `feat(learning): scores CSV for hubs and admins and reporting facts` | PRG-02, REP-01 (learning facts), HUB-03 scores | J19, J24 | §2, §10 | 0042 | API: hub-scope refusal; audit on export; no demographics from learning | L9, P1, P2 | after L9 | ~250 |
| L20 | `feat(learning): lesson video renditions and delivery` | COU-04, OFL-02a | J14, J15 O1 | §19.3 | 0040 | rendition sizes from the packer stored; page-weight budget check | P5, L3 | waits for P5 (Q9) | ~250 |
| U1 [sec] | `feat(uat): seed and purge synthetic learning data` | UAT-01 (learning part) | J14–J16 | §20 | 0042, 0043 | seed covers all 18 learning tables, certificates and stage unlocks included; purge removes only synthetic rows, under the maintenance role after a snapshot; re-running is idempotent | L2b, L13, L15 | after L15 | ~250 |
| F1 | `feat(offline): learn route table, kill switch and CSP for the worker` | OFL-01a (rest after PR 19) | J15 O2 | §19.2 | 0041 | unit: assessment, sync, certificate and verify routes network-only | PR 19 | PR 19 | ~200 |
| F2 | `feat(offline): /learn offline navigation, manifest and install prompt` | OFL-01b, OFL-01d | J15 O2 | §19.2 | 0041 | Playwright: reload /learn offline; `/learn` added to the bundle-budget check (200 KB eager JS, no Markdown parser) | F1, L4, L6 | PR 19 | ~300 |
| F3 | `feat(offline): update-ready flow that keeps outbox and downloads` | OFL-01c | J15 (O8 code; accepted in R3) | §19.8 | 0041 | Playwright: new build shows Update ready | F1 | PR 19 | ~150 |
| F4 | `feat(offline): per-learner IndexedDB stores and shared-device wipe` | OFL-03a | J15 (O6, O10 code) | §19.4, §19.7 | 0041 | unit: keyed stores; sign-out flushes, and if unsynced events remain asks the learner to confirm before the wipe (spec §19.7) | F1, L5 | PR 19 | ~300 |
| F5 | `feat(offline): client outbox and flush` | OFL-03c | J15 O3 | §19.5 | 0041 | unit: delete only on final outcome, back-off, 401 hold, other learner held | F4, L5 | PR 19 | ~300 |
| F6 | `feat(offline): download manager core` | OFL-02c (part 1) | J15 O1 | §19.3, §19.4 | 0041 | unit: estimate/persist, CORS 200 only, whole-lesson retry, half-written cleanup; hub-origin hook (a pluggable origin for lane H packs) | F2, F4, L7 (media stubbed until P5) | PR 19 | ~380 |
| F7 | `feat(offline): download screen, sizes, quota and cap` | OFL-02c (part 2) | J15 O1 (O9 code) | §19.3, §19.4 | 0041 | Playwright: sizes shown match bytes fetched | F6 | PR 19 | ~350 |
| F8 | `feat(offline): offline playback with ranges, captions and PDFs` | OFL-02d | J15 O2 | §19.3 | 0041 | Playwright: seek offline | F6, L20 | PR 19 | ~200 |
| F9 | `feat(offline): content updates by lesson hash` | OFL-02e | J15 (O7 code) | §19.8 | 0040, 0041 | unit: changed lessons only, atomic swap, removed lesson | F6 | PR 19 | ~300 |
| F10 | `feat(offline): practice quizzes offline` | OFL-04 | J15 O12 | §19.1 | 0041, 0042 | API: practice result never changes a stage; Playwright O12 | F5, L7, L10 | PR 19 | ~300 |
| F11 | `feat(offline): connection pages for online-only routes` | OFL-05a, OFL-05b (worker side) | J15 O2, O4 | §19.1, §19.6 | 0041, 0042 | Playwright: Jobs and assessment show the block offline | F2, L10 | PR 19 | ~150 |
| F12 | `feat(offline): offline analytics queue` | OFL-03d | J15 O11 (R3) | §19.10 | 0041 | O11 against a mock endpoint | F4 | moved to R3 with O11 (Q10 ruling) | ~200 |
| T1 | `test(e2e): journey 7 offline in CI` | TST-09 | J15 O1–O4, O12 | §19.11 | 0041 | TST-09 green on every PR to develop | R0 PR 29 harness, F2, F5, F7, F10, F11 | PR 19 | ~350 |
| T2 | `test(e2e): journey 6 with placement and re-attempt` | TST-10 | J14 | §19.11 | 0042 | TST-10 green | L10, L11, L11b | after L11 | ~300 |
| T3 | `test(e2e): journey 8 certificate with the portfolio stub` | TST-11 | J16 | §19.11 | 0043 | TST-11 green | L13, L14, L15 | after L15 | ~250 |
| E1 | Evidence, no PR: pilot course loaded and tested across devices; partial OFL-06 matrix (O1–O5, O12 on real devices) | COU-07, OFL-06 (partial) | J14, J15 | §19.11 | — | device matrix filled for the release candidate | L3, L6, T1, content team | after T1 | — |

## 3. What can run in parallel

- **Schema queue, one owner:** P1 → L1 → L2 → P2. L2b follows L2 straight away.
- **Once L1 and L2 merge:** L3 (import), L4 (catalogue and enrol), L5 (sync), L7 (bundle; media stubbed), L16 (self-assessment).
- **Once L2b merges, in parallel:** L8 (assessments), L11b (track choice), L13 (portfolio, also needs P2), L14 (certificate page and verify), L15 (revoke and reissue).
- Each slice writes its own files under `src/sldtp/learning/` and `src/lib/server/data/learning-*.ts`, plus its own routes. Shared files (`learning/index.ts`, `learning/schemas.ts`, `route-inventory.json`) take append-only edits. Each branch is updated from `develop` before it merges.
- **Needs PR 19:** F1–F11 and T1. None of the server slices waits for PR 19.
- **Needs other modules:** L11, L12, L13 and L19 need P2 (hubs). Every route needs P3. L20 waits for P5.

## 4. Critical path

- Client offline chain: PR 19 → F1 → F2 → F6 → F7 → T1 → E1.
- Assessment chain: P1 → L1 → L2 → L2b → L8 → L9 → L10 → T2.
- Certificate chain: L2b → (L13, L14, L15 in parallel) → T3.

Server slices settle the contracts the client slices build against. This matches spec §20.3 (wave 1 is server work).

## 5. Not in these slices

- HUB-CS-01 (signed packs) and HUB-CS-03 (hub discovery) are lane H. They consume L7 bundles and the F6 download manager under ADR-0033.
- OFL-02f resumable downloads: whole-lesson retry in R1; OFL-02f only on evidence (Q13 ruling).
- OFL-03d offline analytics (F12): R3 with O11 (Q10 ruling).
- Hub CSV and admin result recording (spec §19.6): R3 candidate (Delivery Lead).
- STG-04 full is R4. QUZ-07 is R3. GAP-06 Q&A is R3.

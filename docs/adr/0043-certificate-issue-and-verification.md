<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# ADR-0043: Programme certificate with a random serial and a public verify page

- Status: Proposed
- Review: Reviewed by the CTO 7 Dec 2026, approved with changes; accepted when the Delivery Lead questions close
- Date: 2026-12-07
- Deciders: CTO, Delivery Lead, tech lead
- Relates to: ADR-0042, ADR-0006 (step-up), ADR-0023 (headers), ADR-0039 (CSP); data-model-final §2.3; spec §19.6
- Serves: CRT-01 to CRT-05, S2J-03, ACC-04 (learning record), TST-11; journey J16

## Context and problem statement

A certificate is issued once per learner when all three stages are complete (CRT-01). It shows name, programme, date and a QR code (CRT-02). Anyone can verify it on a public page that shows only name, programme, date and valid or revoked (CRT-03). Admins revoke and reissue behind step-up (CRT-04). Employers see it on applications (S2J-03). The credential format still needs MoCTI's agreement (IR D-6). How do we identify and verify certificates?

## Decision drivers

- Unguessable serials. The verify page must not let anyone enumerate holders.
- Revocation takes effect at once
- No key management for a launch credential
- Room for a later ToT certificate and for Open Badges (CRT-08) without a rewrite

## Considered options

1. **Random serial in the database. QR links to `/verify/<serial>`, a live lookup.**
2. **Signed token in the QR** (JWS with an app key). It works offline, but revocation still needs a lookup. It also adds key custody and rotation.
3. **Open Badges 3.0 / verifiable credentials now.** CRT-08 is "Later, only if MoCTI approves".

## Decision outcome

Option 1.

- **Serial:** 12 Crockford base32 characters from 60 random bits (`crypto.randomBytes`), shown in groups of four. It is unique in `certificate.serial`. The lookup is case-insensitive.
- **Issue** happens only inside `completeStageIfReady` (ADR-0042), under the learner lock, once per `(userId, programme)`. A unique key makes a retry a no-op. A learner placed into Stage 3 who passes Stage 3 is certified (Delivery Lead, 7 Dec 2026). `holderName` is a snapshot of the profile name at issue.
- **Verify page** `/verify/[serial]`:
  - Server-rendered, public, and rate-limited per IP.
  - Sends `Cache-Control: no-store` and `X-Robots-Tag: noindex`.
  - Shows holder name, programme, issue date and Valid or Revoked. Nothing else.
  - An unknown serial and a malformed serial get the same "not found" page.
  - Each lookup is logged without the serial in full.
- **Printable certificate page, no PDF in R1** (CTO and Delivery Lead):
  - `/learn/certificate` is a printable A4 page.
  - The QR code is inline SVG from `lean-qr` or `qrcode-generator` (both MIT, no dependencies), added with `deps-approved`.
  - We do not use `pdf-lib`: it has had no release since 2021, and its `pako` dependency is MIT AND Zlib, which is off the allowlist.
  - We do not use `qrcode`.
  - If MoCTI requires a PDF file, `pdfkit` (MIT throughout) is added before R3.
- **Revoke and reissue** are admin actions with step-up. Each is one compare-and-set:
  - revoke: `UPDATE … WHERE serial = $1 AND revoked_at IS NULL RETURNING`;
  - reissue: `… AND revoked_at IS NOT NULL`.
  
  Reissue clears `revokedAt` on the same row and sets `reissuedAt`. The serial is unchanged. The audit rows come from the database trigger (P1).
- **Erasure** (Delivery Lead, 7 Dec 2026): erasing a learner revokes the certificate, replaces `holder_name` with a placeholder, and makes the verify page show "not valid". The placeholder text, the verify-page wording and the fields shown are configuration, not code, because MoCTI may change them (IR D-6).
- **Learning record:** the profile (ACC-04) and the employer applicant view (S2J-03) show the certificate with its verify link. The data comes from `getLearningRecord(ctx, userId)`, which takes an auth context. In the data layer it allows the learner themselves, an admin, or a business member whose business has a real application or submission from that learner. Anyone else gets `NOT_FOUND`.

### Consequences

- Good: no signing keys. Instant revocation. Small code. A badge can be added later from the same row.
- Bad: verification needs the platform online. A printed QR keeps working only while the domain does, so the production hostname must be final before the first issue (OD-5).
- Bad: a printed page depends on the browser's print layout. A PDF can be added later without a schema change.

### Confirmation

CRT-05 tests:

- issue is idempotent;
- no certificate exists without three stage completions;
- the verify page shows only the allowed fields;
- an unknown serial returns the same response as a malformed one;
- a revoked certificate shows Revoked;
- revoke and reissue require admin plus step-up, and a second concurrent revoke changes nothing;
- erasure shows "not valid";
- a business with no application from the learner gets `NOT_FOUND`;
- the rate limit returns 429.

TST-11 runs J16 on staging with the STG-04 stub.

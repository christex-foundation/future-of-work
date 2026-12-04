# ADR-0030: Payment recording in our own database

- Status: Accepted. Amended 2 Dec 2026 (spec v0.11) with the Payment table.
- Date: 2026-12-04
- Deciders: CTO (2 Dec 2026)
- Relates to: [ADR-0028](0028-data-access-layer.md), [ADR-0029](0029-keep-list-cleanup-replaces-allowlist-strip.md)

0030 is the number the CTO fixed for this decision. PR 7 amends this record with a `Payment` table. 0019, 0020, 0025, 0031, and 0032 are not used here.

## Context and problem statement

A payment used to be copied to Airtable, and recording was switched off. `isPostLaunchFeatureDisabled()` returned true, so the payment handlers answered 503. Earncognito received listing reports, spam disputes, verification notices, announce and unpublish notices, and the Discord note after a listing save. Those calls left this database with no row of its own for a report or a dispute.

Feature Decisions v0.4 removes Earncognito, Airtable and Sheets, Sumsub, ZeroBounce, the separate X login, and the Telegram bot. Payment recording (F-50) stays, reshaped: when a business marks a winner paid, the record is stored here.

## Decision drivers

- No outside copy of a payment, a report, or a dispute
- The columns that already store a payment stay until the baseline
- A business member records a payment only for their own business
- A correction does not edit an earlier entry in place
- No admin queue UI in this change

## Considered options

1. Write a `Payment` table now. Rejected. PR 6 moves MySQL to Postgres and PR 7 writes the baseline. A table created here would be thrown away by both.
2. Record the payment on the existing `Submission` fields (`isPaid`, `paymentDetails`), and store listing reports and spam disputes in a new `Report` table. Chosen.
3. Leave payment recording switched off until the `Payment` table exists. Rejected. F-50 is in launch scope.

## Decision outcome

Option 2.

A payment is recorded in our own database when the business marks a winner paid. For now that write is the existing `Submission` fields: `isPaid` and `paymentDetails`. There is no outside copy. A business member may record a payment only for a submission of their own business. `withSponsorAuth` plus `checkListingSponsorAuth` already enforce that match. Writes append. They do not edit an earlier `paymentDetails` object in place. When a tranche is recorded again, the new entry carries who recorded it, when, and the previous transaction id and amount. `paymentSynced` is no longer read. The column stays until PR 7 drops it.

Earncognito and Airtable callers now write rows to our database where the old call sent a report or a dispute. `Report` stores a listing report (`LISTING`) and a spam dispute (`SPAM_DISPUTE`). Business verification, announce, unpublish, and listing save already have their own rows. They do not gain another. Queues are built later, before the production release. This change adds no admin page, no list endpoint, and no queue filters.

`POST /api/sponsor-dashboard/submission/add-payment` still requires `validatePayment` before a crypto row is stored. `POST /api/sponsor-dashboard/listings/verify-external-payment` stores an outside payment that is checked by transaction id. A method field for fiat versus crypto arrives with the `Payment` table.

### Baseline (PR 7, 2 Dec 2026, spec v0.11)

`Payment` is a first-class table linked to `Submission` (`onDelete: Restrict`). Columns: `amount`, `currency`, `method` (`FIAT` | `CRYPTO`), `externalRef` (tx hash or bank/mobile-money reference, unique when present), `recordedById`, `recordedByRole` (`BUSINESS_MEMBER` | `ADMIN`), `recordedAt`, `status` (`RECORDED` | `CONFIRMED` | `VOIDED`), `tranche` (projects pay in tranches; bounties use 1).

- **Who may record.** `recordedBy` is the signed-in user. A business member can record a payment only for a submission of their own business. An admin (`User.role = GOD` stored as `ADMIN` on the row) can see and correct any record.
- **Crypto.** A `CRYPTO` row is written only after on-chain confirmation succeeds (`validatePayment`), with the transaction hash in `externalRef` and `status = CONFIRMED`.
- **Corrections.** Do not UPDATE amount, currency, method or `externalRef`. Void the original (`status = VOIDED`) and insert a correcting row. Always write an `AuditLog` entry. Original values stay on the voided row. One live row per `(submissionId, tranche)` is helper-enforced; Prisma cannot express a partial unique index without failing the drift check.
- **`isPaid` sync.** `recordPayment` runs in one transaction: insert (or void-then-insert); sum non-voided amounts; set `Submission.isPaid` true when the sum reaches the winner reward. `isPaid` is only ever written by this helper.
- **Dropped.** `Submission.paymentDetails` and `Submission.paymentSynced`. API responses still expose `paymentDetails` via `toPaymentDetails`.

### Consequences

- Good: a paid winner has a record in this database, and a report or dispute does too, with no Airtable or Earncognito call.
- Bad: `Report` is a narrow early table. The spec's baseline `Report` is for users reporting posts and people. PR 7 replaces this one. Payments stay on `Submission` fields until that baseline, so a correction is an appended JSON entry rather than a voided `Payment` row. Identity checks are gone, so a winner can be marked paid without Sumsub.

### Confirmation

`add-payment` and `verify-external-payment` are no longer wrapped in `gatePagesHandler`. Route tests cover the own-business rejection, the append, and the report and dispute writes.

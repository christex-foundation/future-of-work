<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Submit work

A signed-in talent opens an open bounty and submits a link. The new `Submission` row is the proof.

## Sub-features

- `submit-open` shows `Submit Now` on an open bounty.
- `submit-auth` asks for email when nobody is signed in.
- `submit-send` walks the drawer and posts the submission.
- `submit-stored` shows `Edit Submission` after the row exists.

## How to get to it (user POV)

- Open `/earn/listing/qa-open-bounty`, or any other open bounty from the board.
- Choose `Submit Now`. A project listing says `Apply Now` instead.

## Driving it with Playwright

Preconditions:

- Doctor reports `auth=valid`.
- The talent Privy user matches a `User` row, the profile is filled, and `CreditLedger` gives that user at least one credit. `prisma/seed.ts` inserts no `CreditLedger` row.
- The listing status is `OPEN`, `isPublished` is true, and the deadline is in the future. Slug `qa-open-bounty` meets that bar.

- **Open the bounty.** Go to `/earn/listing/qa-open-bounty`. Wait for the level-1 heading `QA open bounty`.
- **Start.** Click `getByRole('button', { name: 'Submit Now' })`. Signed out, the dialog shows `Continue with Email`. Signed in, click `getByRole('button', { name: 'Start →' })`.
- **Link.** Wait for the heading that matches `/Where's your/`. Fill `getByPlaceholder('Add a link')` with a public URL. Click `getByRole('button', { name: 'OK', exact: true })`.
- **Tweet and context.** Wait for the heading that matches `/tweet/`, then click `OK`. Wait for the heading that matches `/context/`, then click `OK`.
- **Send.** Wait for the heading that matches `/Look good/`. Click `getByRole('button', { name: /Submit using 1 credit/ })`. Wait for `getByRole('button', { name: 'Edit Submission' })`.
- **Confirm the row.** Read `Submission` for that listing and user. `status` is `Pending`.

## Gotchas

- Without the `PRIVY_TEST_*` names, sign-in cannot start. Stop at `Continue with Email` and record `auth=blocked`. Do not skip the credit or the `Submission` row to call the button a pass.
- `src/pages/api/submission/create.ts` returns `Insufficient credits` when the user has no credit. The seed does not insert `CreditLedger`. A signed-in talent with an empty ledger still fails this journey.
- `/api/email/validate` writes `{ isValid: true }` when `VERCEL_ENV` is not `production`. There is no `SKIP_EMAIL_VALIDATION` flag that skips ZeroBounce on this tree unless `.env.example` has it set.
- `Submit Now` is the bounty label. `Apply Now` is the project label. Slug `qa-open-bounty` is a bounty.

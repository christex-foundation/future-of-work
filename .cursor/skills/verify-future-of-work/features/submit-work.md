# Submit work

A signed-in talent opens an open bounty and submits a link. The new `Submission` row is the proof.

## Sub-features

- `submit-open` shows `Submit Now` on an open bounty.
- `submit-auth` asks for email when nobody is signed in.
- `submit-send` walks the drawer and posts the submission.
- `submit-stored` shows `Edit Submission` after the row exists.

## How to get to it (user POV)

- Open `/earn/listing/e2e-submit-0`, or any other open bounty from the board.
- Choose `Submit Now`. A project listing says `Apply Now` instead.

## Driving it with Playwright

Preconditions:

- Doctor reports `auth=valid` and `redis=up`.
- The talent Privy user matches a `User` row, the profile is filled, and `CreditLedger` gives that user at least one credit. `scripts/db.mjs` inserts no `CreditLedger` row. Without `PRIVY_TEST_TALENT_DID`, `privyDid` is `did:privy:e2e-talent`.
- The listing status is `OPEN`, `isPublished` is true, and the deadline is in the future. Slug `e2e-submit-0` meets that bar.

- **Open the bounty.** Go to `/earn/listing/e2e-submit-0`. Wait for the level-1 heading `E2E Open Listing 0`.
- **Start.** Click `getByRole('button', { name: 'Submit Now' })`. Signed out, the dialog shows `Continue with Email`. Signed in, click `getByRole('button', { name: 'Start →' })`.
- **Link.** Wait for the heading that matches `/Where's your/`. Fill `getByPlaceholder('Add a link')` with a public URL. Click `getByRole('button', { name: 'OK', exact: true })`.
- **Tweet and context.** Wait for the heading that matches `/tweet/`, then click `OK`. Wait for the heading that matches `/context/`, then click `OK`.
- **Send.** Wait for the heading that matches `/Look good/`. Click `getByRole('button', { name: /Submit using 1 credit/ })`. Wait for `getByRole('button', { name: 'Edit Submission' })`.
- **Confirm the row.** `SELECT id, userId, listingId, link, status FROM Submission WHERE link LIKE '%<the host you typed>%'` returns `status` `Pending`.

## Gotchas

- Without `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, `PRIVY_TEST_VERIFICATION_KEY`, `PRIVY_TEST_OTP`, `PRIVY_TEST_TALENT_EMAIL`, and `PRIVY_TEST_TALENT_DID`, sign-in cannot start. Stop at `Continue with Email` and record `auth=blocked`. Do not skip the credit or the `Submission` row to call the button a pass.
- `src/pages/api/submission/create.ts` returns `Insufficient credits` when the user has no credit. The seed does not insert `CreditLedger`. A signed-in talent with an empty ledger still fails this journey.
- The create route calls `queueEmail`. Redis must answer, or the request waits.
- `/api/email/validate` writes `{ isValid: true }` when `VERCEL_ENV` is not `production`, then continues into ZeroBounce because it does not return. A missing `ZEROBOUNCE_API_KEY` can log an error after the first response. There is no `SKIP_EMAIL_VALIDATION` on this branch.
- `Submit Now` is the bounty label. `Apply Now` is the project label. Slug `e2e-submit-0` is a bounty.

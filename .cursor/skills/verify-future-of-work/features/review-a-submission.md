# Review a submission

A sponsor admin opens one submission and marks a winner. The talent, signed in, sees `Bounty Won` on the listing. There is no `/admin` route. Sponsor `ADMIN` is this screen. `User.role` `GOD` bypasses the sponsor check and is not seeded.

## Sub-features

- `review-open` opens the submissions table for one listing.
- `review-winner` sets the winner position from `Select Winner`.
- `review-talent-sees` shows `Bounty Won` to the signed-in talent who owns the submission.

## How to get to it (user POV)

- Sign in as the sponsor, open `/earn/dashboard/listings`, and open the listing's submissions.
- The direct URL is `/earn/dashboard/listings/<slug>/submissions`.

## Driving it with Playwright

Preconditions:

- Doctor reports `auth=valid` and `redis=up`.
- An employer Privy login matches `e2e-employer`, whose `UserSponsors.role` is `ADMIN` for sponsor `e2e-sponsor`.
- Slug `e2e-review-0` has one `Submission` from `e2e-talent`, link `https://example.com/e2e-review`, status `Pending`. The same shape exists for worker slot 1 at `e2e-review-1`.
- The talent can sign in with the same `privyDid` stored on that user.

- **Open the queue.** As the employer, go to `/earn/dashboard/listings/e2e-review-0/submissions`. Click `E2E Talent`.
- **Mark a winner.** Click `getByRole('button', { name: 'Select Winner' })`. Click `getByRole('menuitem', { name: /1st/ })`. `nthLabelGenerator` renders position 1 as `1st`.
- **Talent view.** In a second browser context signed in as the talent, open `/earn/listing/e2e-review-0`. Wait for `getByRole('heading', { name: 'Bounty Won' })`. That heading renders only when the talent's submission has `isWinner` true.
- **Confirm the row.** `SELECT id, isWinner, winnerPosition, status FROM Submission WHERE listingId = '<listing id>'` shows `isWinner` true and `winnerPosition` 1.

## Gotchas

- Privy test secrets are the blocker on a fresh environment. The names are `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, `PRIVY_TEST_VERIFICATION_KEY`, `PRIVY_TEST_OTP`, `PRIVY_TEST_EMPLOYER_EMAIL`, `PRIVY_TEST_EMPLOYER_DID`, `PRIVY_TEST_TALENT_EMAIL`, and `PRIVY_TEST_TALENT_DID`. Doctor prints `auth=blocked reason=placeholder` when launch filled the app id. Do not click `Select Winner` while logged out, and do not treat the login dialog as a review.
- The submission row is already in the seed. Do not drop the `Bounty Won` check because sign-in is blocked.
- `Bounty Won` is queried with the talent's Privy session (`userSubmissionQuery` stays disabled until `authenticated` is true). An anonymous reload of the listing does not prove the win.
- Winner email goes through BullMQ. Redis must be up before the status change that enqueues mail.
- `GOD` is not a separate page and is not created by the listing seed.

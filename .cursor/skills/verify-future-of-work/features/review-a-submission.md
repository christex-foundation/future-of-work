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
- An employer Privy login matches a user with `UserSponsors.role` `ADMIN` for the listing's sponsor.
- The listing has one `Submission` from a talent user. `scripts/seed-listings.mjs` does not insert submissions. `node --env-file=.env scripts/seed-submissions.mjs` does, with `LISTING_SLUG` set, after the schema and the listing exist. That script's `.env` must be the verification `DATABASE_URL`, or the rows land in another database.
- The talent can sign in with the same `privyDid` stored on the submission's user.

- **Open the queue.** As the employer, go to `/earn/dashboard/listings/<slug>/submissions`. Click the talent name.
- **Mark a winner.** Click `getByRole('button', { name: 'Select Winner' })`. Click `getByRole('menuitem', { name: /1st/ })`. `nthLabelGenerator` renders position 1 as `1st`.
- **Talent view.** In a second browser context signed in as the talent, open `/earn/listing/<slug>`. Wait for `getByRole('heading', { name: 'Bounty Won' })`. That heading renders only when the talent's submission has `isWinner` true.
- **Confirm the row.** `SELECT id, isWinner, winnerPosition, status FROM Submission WHERE listingId = '<listing id>'` shows `isWinner` true and `winnerPosition` 1.

## Gotchas

- Privy test secrets are the blocker on a fresh environment. The names are `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, `PRIVY_TEST_VERIFICATION_KEY`, `PRIVY_TEST_OTP`, `PRIVY_TEST_EMPLOYER_EMAIL`, `PRIVY_TEST_EMPLOYER_DID`, `PRIVY_TEST_TALENT_EMAIL`, and `PRIVY_TEST_TALENT_DID`. Doctor prints `auth=blocked` when the three server values are missing or the wrong shape. Do not click `Select Winner` while logged out, and do not treat the login dialog as a review.
- `scripts/seed-listings.mjs` creates no `Submission` row. Running the review clicks against that seed fails because there is no talent name to click. Run `scripts/seed-submissions.mjs` first. Do not delete the winner assertion because the seed was short.
- `Bounty Won` is queried with the talent's Privy session (`userSubmissionQuery` stays disabled until `authenticated` is true). An anonymous reload of the listing does not prove the win.
- Winner email goes through BullMQ. Redis must be up before the status change that enqueues mail.
- `GOD` is not a separate page and is not created by the listing seed.

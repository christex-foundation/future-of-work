<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Review a submission

A sponsor admin opens one submission and marks a winner. The talent, signed in, sees `Bounty Won` on the listing. There is no `/admin` route. Sponsor `ADMIN` is this screen. `User.role` `GOD` bypasses the sponsor check.

## Sub-features

- `review-open` opens the submissions table for one listing.
- `review-winner` sets the winner position from `Select Winner`.
- `review-talent-sees` shows `Bounty Won` to the signed-in talent who owns the submission.

## How to get to it (user POV)

- Sign in as the sponsor, open `/earn/dashboard/listings`, and open the listing's submissions.
- The direct URL is `/earn/dashboard/listings/<slug>/submissions`.

## Driving it with Playwright

Preconditions:

- Doctor reports `auth=valid`.
- An employer Privy login matches `qa-sponsor-alpha`, whose `UserSponsors.role` is `ADMIN` for sponsor `qa-sponsor-alpha`.
- `prisma/seed.ts` inserts an `Approved` winner on `qa-winners-bounty`, not a `Pending` row. To prove marking a winner, you need a `Pending` submission that you created, or you only confirm the seeded winner on that listing.

- **Open the queue.** As the employer, go to `/earn/dashboard/listings/qa-winners-bounty/submissions`.
- **Mark a winner.** On a `Pending` row, click `getByRole('button', { name: 'Select Winner' })`. Click `getByRole('menuitem', { name: /1st/ })`.
- **Talent view.** In a second browser context signed in as the talent, open `/earn/listing/<slug>`. Wait for `getByRole('heading', { name: 'Bounty Won' })`. That heading renders only when the talent's submission has `isWinner` true.
- **Confirm the row.** Read `Submission` for that listing. `isWinner` is true and `winnerPosition` is 1.

## Gotchas

- Privy test secrets are the blocker on a fresh environment. Doctor prints `auth=blocked reason=placeholder` when launch filled the app id. Do not click `Select Winner` while logged out, and do not treat the login dialog as a review.
- The seed does not insert a `Pending` submission. Do not drop the `Bounty Won` check because sign-in is blocked.
- `Bounty Won` is queried with the talent's Privy session. An anonymous reload of the listing does not prove the win.
- `GOD` is seeded as `qa-admin`. That user is not a substitute for a Privy session.

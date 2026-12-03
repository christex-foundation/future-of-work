# Post a listing

A sponsor signs in and publishes a project from the dashboard. The new row is visible in the dashboard and, when publish succeeds, on the public listing URL.

## Sub-features

- `post-dashboard` opens the sponsor listing list.
- `post-create` fills the listing form and publishes.
- `post-live` shows the new title on the public listing page when `isPublished` is true.

## How to get to it (user POV)

- Open `/earn/dashboard/listings`. A signed-out visitor gets the login dialog. The button is `Continue with Email`.
- A signed-in user with `currentSponsorId` who opens `/earn` is sent to `/earn/dashboard/listings`.
- Choose `Create new listing`, or open `/earn/dashboard/new`.

## Driving it with Playwright

Preconditions:

- Doctor reports `auth=valid` and `redis=up`.
- The Privy employer account is a member of a sponsor. `UserSponsors.role` for that pair is `ADMIN`, or `User.role` is `GOD`.
- `e2e-employer` is that sponsor admin only when the Privy login's user id equals the seeded `privyDid`. Without `PRIVY_TEST_EMPLOYER_DID`, that value is `did:privy:e2e-employer`.

- **Sign in.** Follow the email steps in the skill. Stop when `auth=blocked`.
- **Open the dashboard.** Go to `/earn/dashboard/listings`. Wait until `Continue with Email` is gone. The create control is `getByRole('button', { name: 'Create new listing' })`. View toggles are `getByRole('button', { name: 'Board view' })` and `getByRole('button', { name: 'Table view' })`.
- **Create.** Go to `/earn/dashboard/new`. Wait for the text `Listing Title`. The type control is `getByRole('combobox')`. Choose `getByRole('option', { name: 'Project' })`, then `getByRole('button', { name: 'Yes, Change Type' })`. Fill `getByPlaceholder('Frontend Development for Superteam')` with a new title. Click `.ProseMirror` and type the description. Click `getByPlaceholder('Select skills...')`, then `getByRole('option', { name: 'React', exact: true })`. Open the rewards control with `getByRole('button', { name: /Rewards/ })`, fill `getByPlaceholder('10,000')` with `500`, and click `Continue`. In the deadline group, click `getByRole('button', { name: '1 Week' })`.
- **Publish.** Click `getByRole('button', { name: 'Publish', exact: true })`. If `Publish anyway` is visible, click it. Wait for the heading `Your Listing is Live` or a heading that matches `/verify your listing/i`.
- **Confirm the row.** `SELECT slug, title, isPublished, type FROM Bounties WHERE title = '<the title you typed>'` returns one row. If `isPublished` is true, open `/earn/listing/<slug>` and wait for the title. If it is false, the title is on `/earn/dashboard/listings` and not on the public board.

## Gotchas

- There is no dedicated Privy test app in this environment unless `PRIVY_TEST_APP_ID`, `PRIVY_TEST_APP_SECRET`, `PRIVY_TEST_VERIFICATION_KEY`, `PRIVY_TEST_OTP`, `PRIVY_TEST_EMPLOYER_EMAIL`, and `PRIVY_TEST_EMPLOYER_DID` are set. Doctor prints `auth=blocked`. The dashboard then stays on the login dialog. That is a failed precondition, not a failed selector.
- Publish imports `queueEmail`, which constructs a BullMQ queue on `REDIS_URL` at module load. A down Redis waits inside the publish request. Doctor must show `redis=up` before this drive.
- `src/layouts/Sponsor.tsx` sends an authenticated user with no `currentSponsorId` to `/earn`. A talent login cannot publish.
- `e2e-employer` cannot pass the dashboard until a Privy login returns the same `privyDid` the seed stored.

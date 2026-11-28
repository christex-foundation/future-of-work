# Talent profile

A visitor opens a public talent page and reads the name. The owner can edit the profile only after signing in as that user.

## Sub-features

- `profile-public` shows the seeded user's name and username.
- `profile-share` opens share from the public page.
- `profile-edit` opens the editor for the signed-in owner.

## How to get to it (user POV)

- Open `/earn/t/e2e-talent`.
- From a listing, the sponsor link goes to `/earn/s/e2e-sponsor`, which is the sponsor page, not this profile.

## Driving it with Playwright

Preconditions:

- The seed user exists. `scripts/db.mjs` inserts `username` `e2e-talent`, `firstName` `E2E`, `lastName` `Talent`, and `isTalentFilled` true. `User.private` defaults to false. The `privyDid` is `PRIVY_TEST_TALENT_DID` or `did:privy:e2e-talent`.
- Doctor reports `database=up`.

- **Open the profile.** Go to `/earn/t/e2e-talent`. Wait for `getByRole('heading', { level: 1, name: 'E2E Talent' })`. The page also shows `@e2e-talent`.
- **Share.** Click `getByRole('button', { name: 'Share' })`. The share dialog opens. This does not change the user row.
- **Confirm the row.** Read `User` where `username` is `e2e-talent`. `firstName` is `E2E`, `lastName` is `Talent`, and `isTalentFilled` is true.
- **Edit.** Sign in as that user, then click `Edit Profile`. The URL becomes `/earn/t/e2e-talent/edit`. `Edit Profile` renders only when `isOwner` is true.

## Gotchas

- Without `PRIVY_TEST_TALENT_DID`, the seeded `privyDid` is `did:privy:e2e-talent`. That value is not a Privy user. `Edit Profile` stays hidden until a real Privy session matches this row. Do not mark edit as proved from the public page.
- A missing username renders an empty profile, not a 404. `getServerSideProps` returns `talent: null` when the user is absent. If the heading is missing, the seed did not run.
- `Share` is visible to every visitor. `Edit Profile` is not.

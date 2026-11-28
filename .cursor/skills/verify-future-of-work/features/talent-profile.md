# Talent profile

A visitor opens a public talent page and reads the name. The owner can edit the profile only after signing in as that user.

## Sub-features

- `profile-public` shows the seeded user's name and username.
- `profile-share` opens share from the public page.
- `profile-edit` opens the editor for the signed-in owner.

## How to get to it (user POV)

- Open `/earn/t/christex_admin`.
- From a listing, the sponsor link goes to `/earn/s/christex-foundation`, which is the sponsor page, not this profile.

## Driving it with Playwright

Preconditions:

- The seed user exists. `scripts/seed-listings.mjs` inserts `username` `christex_admin`, `firstName` `Christex`, `lastName` `Foundation`, and `isTalentFilled` 1. `User.private` defaults to false.
- Doctor reports `database=up`.

- **Open the profile.** Go to `/earn/t/christex_admin`. Wait for `getByRole('heading', { level: 1, name: 'Christex Foundation' })`. The page also shows `@christex_admin`.
- **Share.** Click `getByRole('button', { name: 'Share' })`. The share dialog opens. This does not change the user row.
- **Confirm the row.** `SELECT username, firstName, lastName, private, isTalentFilled FROM User WHERE username = 'christex_admin'` returns those seed values.
- **Edit.** Sign in as that user, then click `Edit Profile`. The URL becomes `/earn/t/christex_admin/edit`. `Edit Profile` renders only when `isOwner` is true.

## Gotchas

- The seeded `privyDid` is `seed:<user id>`. It is not a Privy user id. `Edit Profile` stays hidden until a real Privy session matches this row. Do not mark edit as proved from the public page.
- A missing username renders an empty profile, not a 404. `getServerSideProps` returns `talent: null` when the user is absent. If the heading is missing, the seed did not run.
- `Share` is visible to every visitor. `Edit Profile` is not.

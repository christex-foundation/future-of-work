<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Talent profile

A visitor opens a public talent page and reads the name. The owner can edit the profile only after signing in as that user.

## Sub-features

- `profile-public` shows the seeded user's name and username.
- `profile-share` opens share from the public page.
- `profile-edit` opens the editor for the signed-in owner.

## How to get to it (user POV)

- Open `/earn/t/qa-talent-1`.
- From a listing, the sponsor link goes to `/earn/s/qa-sponsor-alpha`, which is the sponsor page, not this profile.

## Driving it with Playwright

Preconditions:

- The seed user exists. `prisma/seed.ts` upserts `username` `qa-talent-1`, `firstName` `QA`, `lastName` `TalentOne`, and `isTalentFilled` true. `User.private` defaults to false.
- Doctor reports `database=up`.

- **Open the profile.** Go to `/earn/t/qa-talent-1`. Wait for `getByRole('heading', { level: 1, name: 'QA TalentOne' })`. The page also shows `@qa-talent-1`.
- **Share.** Click `getByRole('button', { name: 'Share' })`. The share dialog opens. This does not change the user row.
- **Confirm the row.** Read `User` where `username` is `qa-talent-1`. `firstName` is `QA`, `lastName` is `TalentOne`, and `isTalentFilled` is true.
- **Edit.** Sign in as that user, then click `Edit Profile`. The URL becomes `/earn/t/qa-talent-1/edit`. `Edit Profile` renders only when `isOwner` is true.

## Gotchas

- Without a real Privy subject on that user, `Edit Profile` stays hidden. Do not mark edit as proved from the public page.
- A missing username renders an empty profile, not a 404. `getServerSideProps` returns `talent: null` when the user is absent. If the heading is missing, the seed did not run.
- `Share` is visible to every visitor. `Edit Profile` is not.

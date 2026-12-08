<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Future of Work verification map

This directory is the maintained source for user-facing checks. Read this index, then follow one feature file.

## Baseline preconditions

- Follow the root README only to install mise and Postgres, then launch with `bash .cursor/skills/verify-future-of-work/scripts/launch.sh`. Do not run `mise run setup` yourself.
- The app is usable at `http://127.0.0.1:3000` unless `VERIFY_PORT` says otherwise.
- The database is the one in `.run/env`. Setup is Postgres 17 through `launch.sh`.
- The seed is `prisma/seed.ts`: sponsor `qa-sponsor-alpha`, talent `qa-talent-1`, open slug `qa-open-bounty`, winners slug `qa-winners-bounty` with an `Approved` submission, draft slug `qa-draft-bounty`.
- `bash .cursor/skills/verify-future-of-work/scripts/doctor.sh` shows `process=up`, `healthz=ok`, and `database=up`.
- Drive only the server whose pid is in `.run/pid`.

## Driving conventions

- Start from the baseline unless the feature file adds a precondition.
- Use `getByRole` and the accessible name. This repo has no `data-testid`.
- Run the public board through `bash .cursor/skills/verify-future-of-work/scripts/drive-browse.sh`.
- For any other feature, use Playwright against the same base URL and the selectors in that file.
- Keep evidence. Cleanup does not delete it.

## Proof and skip reporting

- Save the action and the state after it.
- A UI proof has a screenshot and an ARIA snapshot.
- A read of stored state is a second query, not the same response the screen already showed.
- Record the feature id, the URL, and the entry you used.
- When a path cannot be reached, record the URL you opened and the missing precondition. Do not mark a different path as a pass for that feature.

## Features

- [Browse listings](browse-listings.md) is the public board. It does not need a Privy login.
- [Talent profile](talent-profile.md) is the public page for the seeded user `qa-talent-1`.
- [Post a listing](post-a-listing.md) is the sponsor dashboard. It needs a Privy employer login.
- [Submit work](submit-work.md) is the talent submission drawer. It needs a Privy talent login and a credit.
- [Review a submission](review-a-submission.md) is the sponsor review of a submission. It needs a Privy employer login.

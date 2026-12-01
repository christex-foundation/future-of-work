## What does this PR do?

## Where should the reviewer start?

## How should this be manually tested?

## Any background context you want to provide?

## What are the relevant issues?

## Screenshots (if appropriate)

## Verification

- [ ] All database access goes through lib/server/data/, and every new route requires auth unless it is on the public-route list.
- [ ] All new input is validated with a schema at the boundary, and any outbound fetch or proxied content uses lib/server/safe-fetch.
- [ ] No secrets or personal data in code, URLs, logs, tests, or PR text, and any exposed secret has been rotated.
- [ ] New auth endpoints and paid third-party calls are rate limited, and new direct dependencies have the deps-approved label.
- [ ] If the change touches auth, payments, personal data, or database roles, it matches the spec's threat model and grants list. The tech lead reviews it against them, and can ask the Security Engineer for a review.
<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# ADR-0048: Daily org security check via a GitHub App

- Status: Accepted
- Date: 2026-12-11
- Deciders: issue #279
- Relates to: [deployment](../architecture/deployment.md), exit bar S11, handbook Security baseline

## Context and problem statement

Organisation 2FA and repo access drift were checked by hand (S11, Security Engineer org MFA and access lines). #279 asks for a daily scheduled check that reports drift and does not change org settings.

## Decision drivers

- Read-only org scopes
- Short-lived installation token, not a PAT
- Secret and variable names only in the workflow
- Fail closed when the App is not installed
- No new npm dependency
- Tick remains the only job that ticks checkboxes

## Considered options

1. **Scheduled workflow, GitHub App token, logic in `scripts/org-security-check.ts` (chosen).** `actions/create-github-app-token` mints a one-hour token with org administration read, members read, and metadata read. `GITHUB_TOKEN` opens or updates one `fow-board` drift issue. Fixtures prove pass and fail.
2. A PAT in Actions secrets. Long-lived. Broader than an installation token.
3. Skip the job when App secrets are empty. A silent skip hides that David has not installed the App.

## Decision outcome

Option 1.

`.github/workflows/org-security-check.yml` runs on `schedule` and `workflow_dispatch`. GitHub starts those events from the default branch. The job fails with `Org security-check GitHub App secrets are unset.` when `vars.ORG_SECURITY_APP_CLIENT_ID` or `secrets.ORG_SECURITY_APP_PRIVATE_KEY` is empty. Checkout uses `persist-credentials: false`. Third-party actions are SHA-pinned. The script does not PATCH org or repo settings.

The approved list is `docs/security/org-access.json`. It holds GitHub roles and handles only, no emails. The committed list uses the `owner` role and no handles.

A failing run opens or updates one issue titled `Org security check failed` with label `fow-board` and marker `<!-- org-security-check -->`. It does not tick, untick, close, or reopen S11 issues. Tick still owns checkbox edits.

### Consequences

- Good: daily drift is a red Actions run and one board issue. App permissions stay read-only for org data.
- Bad: the live job waits on the App being installed. Until the workflow file is on `main`, schedule and dispatch do not start.

### Confirmation

`tests/unit/org-security-check.test.ts`. Fixture dirs under `tests/unit/fixtures/org-security/`.

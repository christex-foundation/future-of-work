<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# S11 account protection checklist

Exit bar S11. Two-factor sign-in and a second Christex admin on GitHub, Vercel, Neon, Sentry, Upstash, and Cloudinary. GitHub organisation requires 2FA. Neon `require_mfa` is true.

Automated GitHub organisation lines name `.github/workflows/org-security-check.yml`. A passing run of that workflow is enough evidence to tick those lines. Open the workflow's latest green run from the repository Actions tab. Manual lines stay on the evidence pack.

## Automated GitHub organisation lines

Board line ids stay the first token on the issue. A passing run of `.github/workflows/org-security-check.yml` is enough evidence to tick these. Open that workflow's latest green run from the repository Actions tab.

- S11-org-2fa. Board line `S11 (manual: CTO) (organisation part)` on #137. The GitHub organisation requires 2FA. Evidence: latest green run of `.github/workflows/org-security-check.yml` (`org-2fa` in the run summary).
- S11-org-access. Board line `S11 (manual: CTO)` on #139, GitHub owners and this-repo outside collaborators only. They match `docs/security/org-access.json`. Evidence: latest green run of `.github/workflows/org-security-check.yml` (`access-list` in the run summary).

## Manual lines

Tick still leaves `(manual: CTO)` boxes alone. These stay a human check.

- S11-github-second-admin. Board line `S11 (manual: CTO)` on #139, second GitHub organisation owner and per-account 2FA. The workflow lists owners. It does not invite them.
- S11-neon-mfa. Board line `S11 (manual: CTO) (database part)` on #138. Neon `require_mfa` is true. Read back on the database provider.
- S11-hosting-db-admins. Board line `S11 (manual: CTO)` on #143. Current hosting and database admins are organisation members.
- S11-vercel-admins. Board line `S11 (manual: CTO)` on #139, hosting. Two Vercel Owners, each with 2FA.
- S11-neon-admins. Board line `S11 (manual: CTO)` on #139, database. Two Neon Admins, each with 2FA.
- S11-sentry-admins. Board line `S11 (manual: CTO)` on #139, error tracking. Two Sentry Owner or Manager accounts, each with 2FA.
- S11-upstash-admins. Board line `S11 (manual: CTO)` on #139, rate-limit store. Two Upstash Admins, each with 2FA.
- S11-cloudinary-admins. Board line `S11 (manual: CTO)` on #139, media. Two Cloudinary Master Admins, each with 2FA.

Handbook Security baseline lines this workflow covers in part (Engineering practices tab, heading Security baseline):

- MFA. MFA is required on GitHub, Google, Vercel, Neon, and Supabase for every account that touches code or hosting. This workflow checks the GitHub organisation 2FA setting only.
- Access. Each person uses their own account with MFA. This workflow checks GitHub org owners and outside collaborators on this repo against the approved role and handle list.

Exit bar S11 (Account protection) still needs the evidence pack for the six services. This workflow covers the GitHub organisation 2FA setting and the GitHub access list on this repo.

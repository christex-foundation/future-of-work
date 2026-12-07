# ADR-0032: Baseline schema rules

- Status: Accepted
- Date: 2026-12-02
- Deciders: David Ogoo (Christex), CTO
- Relates to: [ADR-0005](0005-mariadb-prisma-migrations-only.md) (amends the baseline section only), [ADR-0031](0031-neon-postgres-with-prisma-adapter-pg.md)
- Spec: v0.11

0032 is the number the CTO fixed for this decision. 0019, 0020, 0025, 0029 and 0031 are not used here.

## Context and problem statement

The inherited Earn schema is a MySQL-era 42-model tree with emulated relations. FoW starts empty on Neon Postgres. This PR lands the kept Earn schema with real foreign keys and snake_case names (FND-09, first slice).

## Decision outcome

**This PR:** 22 tables. 21 kept Earn models plus `Report` (already present from PR 5, now with real keys and snake_case maps). `Payment` is an additive migration after this baseline (PR 7b). The 14 learning tables, `CohortMember`, `HubStaff`, `CourseStaff`, `Placement` and `AuditLog` are additive migrations after this baseline (PR 7c). `PracticeResult` and `ProgressEventReceipt` stay out (R-18).

- **Real foreign keys.** `relationMode = "foreignKeys"`. Every relation has an explicit `onDelete`. Every foreign-key column has a supporting index.
- **snake_case maps.** `@@map` / `@map` in the database; Prisma Client names stay camelCase. `"user"` is quoted in raw SQL (reserved word).
- **Lower-case storage.** `email`, `username`, slugs and `referralCode` are stored lower-cased (PR 6 helper) and checked with `CHECK (col = lower(col))`. Opaque unique keys (`privyDid`, hashes, tokens, ids) are not lower-cased.
- **String ids** (uuid / cuid). `AuditLog.id` (`BigInt` autoincrement) arrives with the learning tables.
- **Enums** stay Prisma names. Values stay as written. `User.role` stays Earn's string values (`GOD`, `USER`, …).
- **Migrations only.** Expand, then contract. CI applies `prisma migrate deploy` to empty Postgres 17, then `migrate diff --from-migrations --to-schema --exit-code`. `prisma db push` is not used.
- **Nothing is carried over** from the interim MySQL database.
- **`Comment.refId` is not a foreign key.** It points at a bounty, a submission or a PoW depending on `refType`. Pin and comment-count helpers look the parent up in application code.
- **`Report`** is the spec shape: `kind` (`LISTING`, `SPAM_DISPUTE`, `PERSON`), `status` (`OPEN`, `REVIEWING`, `RESOLVED`, `DISMISSED`), optional reporter / target / submission links, `resolvedById` / `resolvedAt`. No queue UI.
- **`SetNull`** is used only where losing the pointer is acceptable: `Report.resolvedById`, `Agent.claimedByUserId`, `User.currentSponsorId`, `Bounties.templateId`, `emailLogs.userId`, `Submission.agentId`.
- **User erasure** anonymises the `User` row; it never hard-deletes it. Nothing in this PR deletes users.
- **Payment writes in this PR** still use `Submission.paymentDetails`, `paymentSynced` and `isPaid`. The PR 5 add-payment and verify-external-payment helpers stay.

### Unique text columns

Lower-cased by rule: `user.email`, `user.username`, `user.referral_code`, `sponsors.slug`, `bounties.slug`, `bounties_templates.slug`. Also `unsubscribed_email.email` and `blocked_email.email` (email keys). Hub, skill and course slugs wait for the learning tables.

Opaque ids or keys (not lower-cased): `user.privy_did`, `token_metadata.token_symbol`, `token_metadata.mint_address`, `sponsors.name`, `agent.api_key_hash`, `agent.claim_code_hash`, `user_invites.token`.

### onDelete policy

- **Cascade** for join rows: `UserSponsors`, `UserInvites`, `EmailSettings`, `Scouts`, `SubscribeBounty`, `Agent` (from its `User`), `Comment` replies, `TalentRankings`.
- **Restrict** for evidence: `Submission`, `CreditLedger`, `Report` links, `Bounties` → `Sponsors`, `PoW` → `User`.
- **SetNull** as listed above.

| Child | Field | Parent | onDelete |
| --- | --- | --- | --- |
| Bounties | template | BountiesTemplates | SetNull |
| Bounties | sponsor | Sponsors | Restrict |
| Bounties | poc | User | Restrict |
| BountiesTemplates | sponsor | Sponsors | Restrict |
| BountiesTemplates | poc | User | Restrict |
| Comment | author | User | Restrict |
| Comment | repliedTo | Comment | Cascade |
| Submission | listing | Bounties | Restrict |
| Submission | user | User | Restrict |
| Submission | agent | Agent | SetNull |
| User | currentSponsor | Sponsors | SetNull |
| User | referredBy | User | Restrict |
| Scouts | listing | Bounties | Cascade |
| Scouts | user | User | Cascade |
| Agent | user | User | Cascade |
| Agent | claimedByUser | User | SetNull |
| TalentRankings | user | User | Cascade |
| PoW | user | User | Restrict |
| EmailSettings | user | User | Cascade |
| UserSponsors | user | User | Cascade |
| UserSponsors | sponsor | Sponsors | Cascade |
| UserInvites | sender | User | Cascade |
| UserInvites | sponsor | Sponsors | Cascade |
| emailLogs | user | User | SetNull |
| SubscribeBounty | User | User | Cascade |
| SubscribeBounty | Bounties | Bounties | Cascade |
| CreditLedger | user | User | Restrict |
| CreditLedger | submission | Submission | Restrict |
| Report | reporter | User | Restrict |
| Report | targetUser | User | Restrict |
| Report | submission | Submission | Restrict |
| Report | resolvedBy | User | SetNull |

## Expand-then-contract guard

CI runs `scripts/ci/check-migrations.mjs` (Exit Bar H12). Any migration after `0000_baseline` that contains DROP, RENAME, or an `ALTER COLUMN ... TYPE` change fails unless the SQL file has a `-- contract:` line comment. The `0000_baseline` folder is exempt.

## Audit-log grants

`AuditLog` and `Payment` are not in this 22-table baseline. The INSERT-only app-role grants and the database test that uses real roles move to the PR that first adds those tables (R1). This PR does not add the tables or the grants.

// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 Christex Foundation

/**
 * Snapshot bodies of closed fow-board issues whose checklists are not
 * `- [ ] ID` / `- [x] ID` AC lines. A first tick run must change none of them.
 */
import type { IssueSnapshot } from '../../../scripts/tick';

const closedBoard = (number: number, body: string): IssueSnapshot => ({
  number,
  state: 'closed',
  labels: ['fow-board'],
  body,
  isPullRequest: false,
});

/** Closed #131: the only box is `- [x] **H12**:`, not a bare AC ID. */
export const ISSUE_131_BODY = [
  '## Goal',
  '`scripts/ci/check-migrations.mjs` (DROP, RENAME, type change need a `-- contract:` marker; baseline exempt). The `AuditLog` INSERT-only grants and the database test with real roles move to the R1 Payment migration issue, because they need the AuditLog table (CTO ruling)',
  '',
  'Branch name used in the build plan: `chore/migration-guard-audit-role`',
  '',
  '## Release and type',
  '- Release: R0',
  '- Type: Build',
  '',
  '## Spec and plan references',
  '- Spec section: Exit bar §2–§6 (criteria below); build plan §4b (plan PR 25)',
  '- Technical specification: https://docs.google.com/document/d/1W7OTB9blx45li1vg7NX-ZDJHHcpzf3HeEGPB5eB-Pyo/edit',
  '- Release roadmap: https://docs.google.com/document/d/1xVdl-I_anckgZp8AdSei3HSmmlFeCtppW6j9crmUG2c/edit',
  '- Build plan: https://docs.google.com/document/d/1XQE-Zp2jUJq8U3D9UXf05OqoBDy8xVyVVEmNqm_QQY0/edit',
  '- R0 exit bar: https://docs.google.com/document/d/1cUEa1XRbEyuOrVedFxVpBaZOmBq6e3-_GLfM1V_PUes/edit',
  '',
  '## Journeys / exit-bar criteria',
  'Exit-bar criteria: H12 (S8 moved to #235).',
  'Journeys run on the staging preview: J1–J13 baseline set (cleanup proof applies to every PR).',
  '',
  '## Acceptance criteria',
  '- [x] **H12**: Expand-then-contract is enforced by a script, not by memory. A CI script reads each new migration and fails on `DROP`, `RENAME` or column type change unless the file carries a `-- contract:` marker naming the earlier expand migration. `0000_baseline` is exempt. Pass check: A test migration with `DROP COLUMN` and no marker fails `ci`.',
  'Out of scope here: S8 (AuditLog INSERT-only grants and the real-role database test) moved to #235 in R1, per the #51 ruling.',
  '',
  '## Notes',
  'Exit-bar coverage: H12. S8 moves to #235 (R1).',
  'ADR: none (ADR-0032 note)',
  '',
  '## Dependencies',
  'FND-09 / plan PR 7. Related: #235 (R1 Payment and AuditLog migration with INSERT-only grants).',
  '',
  '## PR',
  '#63 (merged)',
].join('\n');

/** Closed #254: prose checklist items, including "The …" and "CI green." */
export const ISSUE_254_BODY = [
  '## Goal',
  'Add the public copy of the product specification (v0.13) to the repository as `docs/spec.md`, with its diagrams as separate image files, and link it from the docs index.',
  '',
  '## Release and type',
  '- Release: R0',
  '- Type: Build',
  '',
  '## Spec and plan references',
  '- Spec section: Product specification (docs in repo)',
  '- Technical specification: https://docs.google.com/document/d/1W7OTB9blx45li1vg7NX-ZDJHHcpzf3HeEGPB5eB-Pyo/edit',
  '- Release roadmap: https://docs.google.com/document/d/1xVdl-I_anckgZp8AdSei3HSmmlFeCtppW6j9crmUG2c/edit',
  '- Build plan: https://docs.google.com/document/d/1XQE-Zp2jUJq8U3D9UXf05OqoBDy8xVyVVEmNqm_QQY0/edit',
  '- R0 exit bar: https://docs.google.com/document/d/1cUEa1XRbEyuOrVedFxVpBaZOmBq6e3-_GLfM1V_PUes/edit',
  '',
  '## Journeys / exit-bar criteria',
  'No exit-bar criterion of its own (docs only).',
  'Journeys run on the staging preview: J1–J13 baseline set (cleanup proof applies to every PR).',
  '',
  '## Acceptance criteria',
  '- [x] `docs/spec.md` exists on `develop` and its first line states that it is the public copy.',
  '- [x] The five spec diagrams are stored as `docs/spec/image1.png` to `docs/spec/image5.png`, and the links in `docs/spec.md` point at them.',
  '- [x] The Start here table in `docs/README.md` links to `docs/spec.md`.',
  '- [x] The §8 payouts text says the Payment table is added in R1 by an additive migration, not in the R0 baseline.',
  '- [x] CI green.',
  '',
  '## Notes',
  'Docs only. No product code, tests or configuration change.',
  '',
  '## Dependencies',
  'None.',
  '',
  '## PR',
  '#248 (merged)',
].join('\n');

/** Closed #258: prose checklist items, including "The …", "On …", "CI …". */
export const ISSUE_258_BODY = [
  '## Goal',
  'Add a verification skill under `.cursor/skills/verify-future-of-work/` that launches the app against Postgres 17 with `mise run setup` and the synthetic seed, checks the running app, and drives the browse-listings feature.',
  '',
  '## Release and type',
  '- Release: R0',
  '- Type: Build',
  '',
  '## Spec and plan references',
  '- Spec section: Exit bar §2–§6 (agent-ready codebase)',
  '- Technical specification: https://docs.google.com/document/d/1W7OTB9blx45li1vg7NX-ZDJHHcpzf3HeEGPB5eB-Pyo/edit',
  '- Release roadmap: https://docs.google.com/document/d/1xVdl-I_anckgZp8AdSei3HSmmlFeCtppW6j9crmUG2c/edit',
  '- Build plan: https://docs.google.com/document/d/1XQE-Zp2jUJq8U3D9UXf05OqoBDy8xVyVVEmNqm_QQY0/edit',
  '- R0 exit bar: https://docs.google.com/document/d/1cUEa1XRbEyuOrVedFxVpBaZOmBq6e3-_GLfM1V_PUes/edit',
  '',
  '## Journeys / exit-bar criteria',
  'No exit-bar criterion of its own.',
  'Journeys run on the staging preview: J1–J13 baseline set (cleanup proof applies to every PR).',
  '',
  '## Acceptance criteria',
  "- [x] The skill's launch, doctor and drive scripts use Postgres 17, `mise run setup` and `prisma/seed.ts`; no leftover engine or old seed references remain.",
  '- [x] On an empty Postgres 17 database, the doctor reports the app and database up, and the browse-listings drive opens the seeded listing and passes.',
  "- [x] The skill's CLI scripts are declared as knip entries, and `pnpm knip` passes.",
  "- [x] CI is not weaker than `develop` (develop's CI workflow kept).",
  '- [x] CI green.',
  '',
  '## Notes',
  'Skill directory, docs pointer, gitignore entries for run output and evidence, and a knip entry glob. No product routes.',
  '',
  '## Dependencies',
  '#132 (FND-27: one-command setup and synthetic seed). Related: #122 (FND-18: agent-ready skeleton).',
  '',
  '## PR',
  '#16 (merged). Follow-up hardening: #262.',
].join('\n');

export const CLOSED_BOARD_SNAPSHOTS: readonly IssueSnapshot[] = [
  closedBoard(131, ISSUE_131_BODY),
  closedBoard(254, ISSUE_254_BODY),
  closedBoard(258, ISSUE_258_BODY),
];

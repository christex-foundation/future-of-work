<!-- SPDX-License-Identifier: AGPL-3.0-only -->
# Custom Semgrep rules

Each `*.yaml` rule in this directory has a same-name fixture (`*.ts` or `*.js`).
CI runs `semgrep --test semgrep-rules`, then scans the tree with `--config semgrep-rules`
while excluding this directory and `*.test.ts` files.

This directory is excluded from `tsc` and Biome lint so a fixture can contain the code the rule rejects.

Boundary rules for `src/sldtp/` (import through `index.ts`, no `src/pages` imports, Prisma only through `src/lib/server/data`) live here as rule-plus-same-name-fixture pairs. The Prisma rule is scoped to `src/sldtp` so kept Earn imports stay until ADR-0028 moves them.

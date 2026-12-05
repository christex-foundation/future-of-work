# ADR-0018: Amend ADR-0002: lighter fork tooling, an allowlist-generated ledger with a reachability check, and dependency advisories always checked

- Status: Accepted (CTO, 27 Nov 2026).
- Date: 2026-11-27
- Deciders: David Ogoo (Christex), CTO, SLDTP tech lead
- Amends: [ADR-0002 Fork code rules](0002-fork-code-rules.md); `docs/fork-and-upstream-sync.md` §7, §8, §9
- Relates to: ADR-0006 (Privy kept), ADR-0007 (allowlist strip), ADR-0008 (no merge, weekly triage), ADR-0014 (Pages Router only, accepted by the CTO on 27 Nov 2026)

Updated: cleanup PR 5 removes the separate X login package this record described as still installed.

## Context and problem statement

ADR-0002 was written for a fork that adapts upstream modules in place and strips subsystem by subsystem. Since then four decisions changed its premises:

1. no merge, only weekly triage (ADR-0008);
2. an allowlist strip that deletes about 93% of `src/` in one PR (ADR-0007);
3. Privy kept (ADR-0006);
4. Pages Router only (ADR-0014, accepted).

Some ADR-0002 machinery now costs more than it protects, and two rules contradict later ADRs. Separately, an upstream change that only touches a path we deleted is auto-skipped as IRRELEVANT. That is right for code, and wrong for **dependency advisories**, because a vulnerable package can still be in our lockfile through code we kept or wrote.

## Decision drivers

- Keep the fork's only free security review (upstream) without paying for machinery the allowlist makes redundant
- One list of what we keep, checked by a machine
- Never skip a vulnerability in something we ship

## Considered options

1. Keep ADR-0002 and the strategy §7 to §8 as written
2. **Amend ADR-0002 as below (chosen)**
3. Drop upstream watching (rejected by ADR-0008; it is option E in the strategy)

## Decision outcome

Option 2. The ADR-0002 text changes as follows. Each rule not mentioned here stays as written, including `src/sldtp/`, the SPDX header, adapt-by-move and delete-don't-flag.

**A1. Dependency advisories are always checked, even when the upstream path was deleted.**

- The `audit` job lives in `.github/workflows/ci.yml`. It runs `pnpm audit --audit-level=high` (fails the job) plus `osv-scanner --lockfile pnpm-lock.yaml` (reports, `continue-on-error`). The aggregate job `ci` needs `audit`. A docs-only change skips `audit`. The job runs against **our** lockfile, independently of upstream. A high or critical advisory in a shipped dependency is patched as soon as the upgrade is ready, and no later than 48 hours once the job is required (strategy D8). Those 48 hours are a maximum. They never delay or gate a dependency upgrade that is ready sooner.
- The weekly triage evaluates the security regex **before** the "only deleted paths" rule, and adds two classes. Neither is ever auto-skipped, and both are listed first:
  - **SECURITY-DEPS**: the commit changes `package.json` or `pnpm-lock.yaml` and matches the security regex, or it bumps a package named in an advisory. The triage owner records, for each package named: (1) whether we ship it (`pnpm why <pkg>`); (2) if we do, whether our version is affected. The outcome is `port` (bump or patch) or `not-affected: <reason>`.
  - **SECURITY-DELETED**: the commit matches the security regex but the change is **not in our tree**. That is a path we deleted, or a new upstream path we never shipped. It is read once for **pattern**, not code. For example, an IDOR fix in upstream's listings means checking the same rule in our rebuilt `src/sldtp/jobs` (ADR-0010). The log records `pattern-checked: <our file or test>`.
- Dependabot or Renovate security updates stay on for the whole lockfile.
- Evidence, re-run 27 Nov 2026 on this branch, range `4b9492b9d..6544345c2`, 95 first-parent commits, ledger = the Daybreak deletions in `.sldtp/deleted-paths`. All **6** security commits surface, and none is IRRELEVANT. They classify as **SECURITY** (the paths still exist on `main`): `#1408`, `#1410`, `#1416`, `#1446`, `af39bd178`, and `#1465`. Sample: [triage-4b9492b-6544345.md](../triage-4b9492b-6544345.md). After the allowlist strip deletes those paths, the same commits classify as SECURITY-DELETED and still appear. There is no SECURITY-DEPS row in this range.

**A2. The deletion ledger is generated from the allowlist and checked for reachability.**

Updated (ADR-0029): the allowlist strip did not land. The allowlist and the generated ledger are archived under [`docs/archive/strip/`](../archive/strip/). The checker is [`scripts/cleanup/check-remove-list.mjs`](../../scripts/cleanup/check-remove-list.mjs). CI runs that command. It does not run `upstream-triage.py --check-imported`.

- [`docs/archive/strip/allowlist.txt`](../archive/strip/allowlist.txt) is the only hand-maintained list. At the strip commit, `node docs/strip/check-strip.mjs --emit-ledger` writes `.sldtp/deleted-paths`. Later deletions re-run it. Move lines (`old -> new`) are still written by hand.
- As written on 27 Nov 2026, [`docs/strip/check-strip.mjs`](../../scripts/cleanup/check-remove-list.mjs) is docs tooling and not a CI job. The required CI job was going to start with the strip PR. Until then, CI ran `python3 scripts/sldtp/upstream-triage.py --check-imported`. That interim check fails when a ledger path still exists and another `.ts` or `.tsx` file imports it through an `@/` specifier. It does not see relative imports, `require`, CSS `@import`, or `public/` assets. The Updated note above is the CI check that replaced that plan.
- The strip PR replaces that command with `check-strip.mjs --strict --ledger docs/archive/strip/deleted-paths`. It fails if a kept file imports a non-kept or ledger path (static, dynamic, `require`, CSS `@import`), if an import doesn't resolve, if a kept file references a non-kept `public/` asset, or if a ledger glob matches a kept file.
- An upstream port that would recreate a deleted path fails the same check. The conflict rule "take ours (stay deleted)" is then enforced, not just written down.

**A3. Triage is scoped to the paths we keep.** The triage table shows SECURITY-DEPS, SECURITY-DELETED, SECURITY, DEPS, BUGFIX-KEPT and MOVED rows. FEATURE-KEPT rows are batched into a monthly skim instead of a weekly decision, and IRRELEVANT rows stay hidden.

**A4. No touch-budget report.** After the allowlist strip, almost no upstream file is edited in place: the kept set is the UI kit, the Privy funnel, `prisma.ts`, a few utils and config. Counting markers adds a report nobody acts on. The reviewer still greps `SLDTP-BEGIN` when a PR edits a kept upstream file.

**A5. Markers only where an upstream file is edited in place.** About 20 files, listed in [`docs/archive/strip/allowlist.txt`](../archive/strip/allowlist.txt), minus the ones moved into `src/sldtp/`. Files moved into `src/sldtp/` need no markers, because adapt-by-move is the rule.

**A6. Corrections to ADR-0002 that follow from later ADRs:**

- Routes are the Pages Router only. The CTO accepted ADR-0014 on 27 Nov 2026. All routes go in `src/pages/` and `src/pages/api/`, and `src/app/` is deleted in the strip. ADR-0002's App Router line is amended to say that.
- The seam table's `src/sldtp/auth/` (roles, TOTP, guards) becomes "roles and guards over Privy" (ADR-0006). The auth seam wraps `getPrivyToken`, not a replacement session. The same correction is in the strategy §7.2 and §9.
- The strategy line that removed Privy with the deleted SaaS packages is struck. `@privy-io/react-auth` and `@privy-io/node` stay.
- ADR-0002 points at [ADR-0001](0001-record-architecture-decisions.md), which records how decisions are kept.

### Consequences

- Good: one list (the allowlist), one checker, and one CI job instead of a hand-kept ledger, a two-way rule, a grep-based import check and a touch-budget report, once the strip PR lands. Advisories can't fall through the IRRELEVANT class.
- Bad: `check-strip.mjs` is ours to maintain (about 150 lines, no dependencies beyond `typescript`). SECURITY-DEPS adds a few minutes to some weekly triages. Until the strip PR, the import check is the narrower `--check-imported` command.

### Confirmation

- This PR's CI runs typecheck and `--check-imported` as required steps, and runs `audit` without failing the workflow while the advisories below are open.
- `check-strip.mjs --strict` becomes a required job in the strip PR, not here.
- The triage log has a SECURITY-DEPS or DEPS row for every upstream lockfile change, and a SECURITY-DELETED row for every security-matching commit whose paths are not in our tree.
- A test PR that bumps a package to a version with a known high or critical advisory fails `audit` once that job is required. A test PR that re-imports a deleted path fails the import check.

### Audit findings on this lockfile (27 Nov 2026)

`pnpm audit --prod --audit-level=high` exits 1. Its summary line is 8 critical, 133 high, 202 moderate, and 37 low. Critical packages: `next` (including GHSA-p293-qw3h-jr36, GHSA-2xp9-vwfh-vxw4, GHSA-vcvr-r3jv-pc5j, and a further critical through 16.4.0), `next-auth` (GHSA-7rqj-j65f-68wh), `protobufjs`, and `shell-quote` (GHSA-w7jw-789q-3m8p, reached through `@privy-io/react-auth`). High rows include `next` again, `axios`, `brace-expansion`, `minimatch`, `fast-uri`, `protobufjs`, `mariadb`, and `sharp`.

`osv-scanner --lockfile pnpm-lock.yaml` (v2.7.1) exits 1. It reports 87 packages affected by 395 known vulnerabilities: 10 critical, 145 high, 205 medium, 29 low, 6 unknown. It says 393 can be fixed.

These are existing advisories on `main`'s lockfile. The `audit` job records them and does not block this pull request. Clearing them is the Next >= 16.4.5 work, which ships as soon as it is ready and no later than the 48-hour maximum. That maximum never delays an upgrade that is ready sooner. It is not a silent skip.

### Advisory log

`next-auth` is a direct dependency and stays one. 4.24.13 to 4.24.15 clears GHSA-7rqj-j65f-68wh, GHSA-xmf8-cvqr-rfgj, and GHSA-x445-f3h2-j279. It is runtime-reachable: `src/pages/api/auth/[...nextauth].ts` links an X account onto the Privy user, and `SessionProvider` is mounted from `src/pages/_app.tsx`. That bump is not an override.

**shell-quote 1.12.0** (`pnpm.overrides`, 27 Nov 2026). Parent chain: `shell-quote@1.8.3` ← `react-devtools-core@6.1.5` ← `react-native@0.84.1`, reached from direct dependencies `@solana/wallet-adapter-react@0.15.39` (through `@solana-mobile/wallet-adapter-mobile`) and `@privy-io/react-auth@3.17.0` (through `x402` → `wagmi` / WalletConnect → `@react-native-async-storage` and `porto`). It is not runtime-reachable in the deployed server or client bundle. The web build resolves `@solana-mobile/wallet-adapter-mobile` to its browser entry, which does not import `react-native`. `react-devtools-core`'s `main` (`dist/backend.js`) does not reference `shell-quote`. The package name is present only in that package's standalone devtools CLI bundle, and `react-native` loads `react-devtools-core` only when `__DEV__` is set. A production `.next` build contains no `shell-quote` string. Advisories on 1.8.3: critical GHSA-w7jw-789q-3m8p (fixed in 1.8.4) and high GHSA-395f-4hp3-45gv (fixed in 1.9.0). The override is 1.12.0, not 1.8.4, because 1.8.4 introduces critical GHSA-pqg4-j6r4-53mv (CVE-2026-102422), which stays open through 1.10.0. 1.11.0 is the first release with no remaining `shell-quote` advisories. 1.12.0 is the latest clean release and sits inside `react-devtools-core`'s `shell-quote@^1.6.1` range.

**protobufjs 7.6.6** (`pnpm.overrides`, 27 Nov 2026). Parent chain: `protobufjs@7.5.4` ← `@opentelemetry/otlp-transformer@0.208.0` ← `@opentelemetry/exporter-logs-otlp-http@0.208.0` ← direct dependency `posthog-js@1.335.5`. It is not runtime-reachable in the deployed server or client bundle. The exporter loads `protobufjs/minimal` (Reader and Writer), not the schema parser where critical GHSA-xq3m-2v4x-88gg runs. `import posthog from 'posthog-js'` resolves to `dist/module.js`, which does not import the exporter. `logs.captureConsoleLogs` in `src/instrumentation-client.ts` calls PostHog's hosted `loadExternalDependency(..., "logs")` script. No app file imports `posthog-js/lib/src/entrypoints/logs.js`, the entry that requires the exporter. A production `.next` build contains no `protobufjs` string. Advisory on 7.5.4: critical GHSA-xq3m-2v4x-88gg (fixed in 7.5.5). 7.6.6 is the override because later 7.x highs and moderates (including GHSA-66ff-xgx4-vchm, GHSA-75px-5xx7-5xc7, GHSA-jvwf-75h9-cwgg, GHSA-685m-2w69-288q, and GHSA-wcpc-wj8m-hjx6) remain until 7.6.5, and 7.6.6 is the latest 7.x release with no remaining advisories. It sits inside `@opentelemetry/otlp-transformer`'s `protobufjs@^7.3.0` range. The 8.x line is a different major and is not the override.

# Audit allowlist

`pnpm audit` reads `pnpm.auditConfig.ignoreGhsas` from `package.json`. This file records why each id is ignored, and the date it expires. `package.json` cannot hold comments.

osv-scanner is advisory. `pnpm audit` is the gate.

Remove an id when the expiry date passes, or sooner if a compatible release fixes it.

| Advisory            | Expiry     | Reason                                                                                                                                                                                                                                             |
| ------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GHSA-mrhx-c7xc-m3w5 | 2027-02-28 | No zod 3 release fixes this advisory. `pnpm audit` reports it twice (zod 3.25.76 from the app and `ai`, zod 3.22.4 from WalletConnect). A global zod 4 override is not safe. porto and knip depend on zod 4, which `pnpm.overrides` pins to 4.6.6. |

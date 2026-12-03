# Archived allowlist strip

These files were the allowlist strip (ADR-0007): the allowlist, the generated deletion ledger, the saved checker output, and the Daybreak deletion ledger that used to live at `.sldtp/deleted-paths`. ADR-0029 supersedes that strip. The checker is now `scripts/cleanup/check-remove-list.mjs`.

`upstream-triage.py` still reads `docs/archive/strip/deleted-paths` by default so the weekly triage keeps classifying deleted upstream paths. The Q&A comment keep from PR #41 is now in `docs/cleanup/keep-guard.txt`.

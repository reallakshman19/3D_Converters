# PR 521: verify v1 review packages, show why an HP calculation is blocked

- Branch: `claude/amazing-lovelace-3faxwa`, base `main@7c4a4a7d`
- Classification: ENGINEERING_CRITICAL area (review custody), display and schema-admission change only. No calculation, tolerance, block or authority flag changes.
- State: draft, waiting for CI and the owner's yes to merge. MERGE_AUTHORITY = OWNER_ONLY.
- Overlap: no other open PR touches an `hp-piping-class` file (checked 2026-12-22). SAFE.

## Findings

1. `tabs/hp-piping-class-review-package-verifier.js` imported `HP_PIPING_CLASS_REVIEW_DISPOSITION_PACKAGE_VERSION`, which now means v2, for its v1 slot. The accepted list was v2 and v2, so v1 packages were refused and `verifyV1` was never reached.
2. Engine calculations report failures in `trace.errors[]`. The intake review read `trace.code` and `trace.message`, which engine results do not have, and printed "unknown reason". The workbench notice printed no reason at all.

## Changed files

- `tabs/hp-piping-class-review-package-verifier.js`: accepts the v1 schema.
- `tabs/hp-piping-class-calculation-blockers.js` (new, 60 lines): lists the blocked calculations with code and reason, and renders them.
- `tabs/hp-piping-class-intake-package-review.js`: uses that list for its issues.
- `tabs/hp-piping-class-workbench-tab.js`: shows that list in the calculation notice.
- `docs/tabs/`: byte-identical copies of the four files.
- `tests/hp-piping-class-intake-package.test.mjs` (3 tests added), `tests/hp-piping-class-review-package-verifier-v2.test.mjs` (2 added).
- `.backups/log.json`: backup entries.
- This report.

## Invariants kept

- A blocked calculation stays blocked; only its message and issue code differ.
- `INTAKE_PACKAGE_CANONICAL_CALCULATION_BLOCKED` stays as the code when a calculation gives none.
- A v1 receipt still reports `NOT_AVAILABLE_V1` entry integrity and no design, release or Code authority.

## Validation

| Check | Status | Basis |
|---|---|---|
| New tests | PASS 5/5 | run locally |
| New v1 tests on the old code | FAIL as expected, 2/2 | run on an unmodified copy |
| All `hp-*` and `b313-chapter-ix*` tests | 27 failures before and after, same names | run locally on both |
| `verify-hp-piping-class-real-workbench.mjs` | FAIL 8/10, same two as main | run locally on both |
| Browser: v1 and v2 packages, Salt mismatch in import and workbench | PASS | local Chromium, app and `docs/` copy |
| `validate-hp-piping-class-intake-roundtrip-browser.mjs` | NOT_RUN to completion | hit a 100 s local limit on main and on this branch; unpkg.com is blocked here |
| Hosted CI | NOT_RUN when written | see the PR |

## Left alone: causes of the ten test files that fail on main

| `hp-piping-class-` test | Cause |
|---|---|
| legacy-kd3-hard-block | Its stand-in page has no `children` list. The blocks hold in a real browser. |
| intake-package-failclosed | Test 2 alters a shared header list, which breaks tests 3 to 7. With that corrected and this PR, all 8 pass. |
| review-package-verifier | Builds v2 packages in an earlier format the app no longer writes. |
| review-package-verifier-ui, engineering-review-disposition-ui, intake-package-ui, native-editors, native-shell, real-workbench | Expect old wording, file names or version tags. |
| master-ownership | Expects a hard block that PR 673 made advisory, as the owner authorised. |

## Risk

Packages in the earlier v2 format are still refused with "v2 chain metadata is invalid". Whether any exist is not known.

## EXACT_NEXT_ACTION

Compare CI on the PR head with main, then ask the owner whether to merge.

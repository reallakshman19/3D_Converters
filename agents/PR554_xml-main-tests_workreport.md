# Work report: fix the X5a and UXML docs-mirror tests failing on main (R86)

## Assignment
Four tests outside the engineering set failed on main 0b6f00b1:
`tests/uxml-to-cii-converter.test.mjs` "docs mirror carries the same converter files" and
`tests/x5a.test.mjs` T2, T3 and T6. Find each cause; fix code, not expected values.
No open PR or branch fixed them (checked open PRs and branches updated since Dec 23).

## Causes (bisected)
| Test | First bad commit | Cause | Fix |
|---|---|---|---|
| UXML docs mirror | f1f88c2b (Dec 23, Iso Draw UXML) | `converters/uxml-cii/uxml-to-psi-xml.js` gained `useSourceMassKg`; the docs copy did not | Copied the source file to `docs/` (byte-identical) |
| X5a T2, T3 | e845c7a7 (Dec 23, standalone CII warnings) | The new `CII_PROCESS_SOURCE_GAPS` warning correctly reports that the invented test XML has no Pressure/Temperature. The warning is intended; the fixture was incomplete | Test fixture branches now carry Pressure1 = 1 and Temperature1 = 20, so the test checks only the Mode B config warning it was written for. Expected warnings unchanged |
| X5a T6 | 72469ef0 (Nov 21, UXML stage downloads), then later commits | Four production imports had no `?v=` key while every other importer of the same module had one, so a browser loads two copies of the module: stage-files → workflow-service, shell → stage-downloads, run-readiness and run-recovery → workflow-types. Separately, later PRs (PU-A1 r10, fea handoff) bumped the app entry chain keys that T6 froze at `20261113-x5a-2`; the PU-A1 import-chain test pins those newer keys, so both tests could never pass together | Added the matching keys (`20261113-x5a-2` for workflow-service and stage-downloads, `20261113-x4-1` for workflow-types, as the X4 contract requires). T6 now requires every X5a-chain importer to carry a key dated 20261113 or later instead of exactly `x5a-2`. The X4 direct-key checks and the docs mirror checks stay exact |

## Results
- `node --test tests/x5a.test.mjs tests/uxml-to-cii-converter.test.mjs`: PASS, 31 of 31 (was 27 of 31).
- 421 XML-area test files (`xml|uxml|x4|x5|cii|psi|stage|v045`), main vs branch: main 80 failing, branch 77 failing. The 4 tests above are fixed. One PS4131 Step 7 test failed once under 4-way concurrency on the branch; it passes alone on both main and branch (timing, not this change). No other change.
- Browser: NOT_RUN.

# Work report: R9.5 drawings on the pages that had none

Assignment: roadmap R9.5. Drawings for B31.3 thickness, B31.3 material design, AIV, the three bolt calcs and empirical weight, to the owner's quality bar of 22 Dec 2026. Draft PR 509 on `fix/pipe-od-exact-r99` (PR 507). Owner merges only.

## Change
- New drawings: `tabs/engineering-schematics/b313-schematic.js`, `bolt-schematic.js`, `weight-schematic.js`, `aiv-schematic.js`, registered through `pipe-bolt-weight-renderers.js` (one import and one line in `index.js`).
- Step breakdowns: `validation/pipe-bolt-weight-analyzers.js` (one import and one line in `analysis-formatter.js`). They read returned values only.
- Results tab: `tabs/engineering-console-plain-result.js` adds the result sentence and the steps. Every calc that already had steps in its validation report now shows them on the Results tab too.
- AIV: `tabs/vibration-aiv-drawing-view.js` puts the drawing, result line and steps at the top of the AIV workspace. The D.2.3 record drawing is untouched.
- Fix (came in with PR 505): a pipe size pick wrote `[object Object]` into mill tolerance, so the two B31.3 pages could not calculate after a pick. Object values are now written as JSON.
- Fix: unit boxes overlapped the next field when the drawing sits beside the form (one CSS line).
- `wrapSchematicFigure` takes an optional `statusKind`, so a failed check shows an amber badge. Default output is unchanged.

No kernel, factor, default, unit or export changed.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-pipe-bolt-weight-drawings.test.mjs (new) | PASS 17/17 |
| Engineering, vibration, bolt, weight, hazard and app tests, against PR 507 | Same 87 failures before and after, none new |
| docs/ mirrors | PASS, byte-identical |
| Headless Chromium, seven pages, picks applied where a picker exists | PASS, no page errors |
| eng-calc-test-set on the PR | PASS (`compare`) |
| controlled-source-qualification on the PR | FAIL before any test runs: it cannot check out `reallaksh19/Common`. It runs only when AIV files change, so PR 507 never triggered it; it fails the same way on the earlier AIV branches |
| Other red checks on the PR | Same as on PR 507 |
| Validation suites and records for the six B31.3, bolt and weight calcs | NOT_RUN: none exist (see below) |

In the browser run, cdn.sheetjs.com is blocked here, so the AIV page was given the npm `xlsx` 0.18.5 module in its place. The bolt pages have no picker yet and the weight page had none at that time, so their values were typed.

## After merging main (7886f18)
| Check | Result |
| --- | --- |
| tests/engineering-pipe-bolt-weight-drawings.test.mjs | PASS 18/18 |
| Engineering, vibration, bolt, weight, hazard and app tests, against main 7886f18 | Same 87 failures as main, none new |
| Headless Chromium on the top of the stack (PR 512) | PASS, no page errors |

Main made the four B31.3 allowances required. The drawing used to add up the ones entered, as if a blank were 0; it now shows "c = ?" and "Incomplete" until all four are entered. A new test covers it. The screenshots further down were taken before the merge; these two after it:
![B31.3 with blank allowances](evidence/PR509-r95/b313-blank-allowance-after-main.png)
![Weight page filled by the picker](evidence/PR509-r95/weight-picker-after-main.png)

## Screenshots
B31.3 thickness, NPS 6 Sch 40 and A106 B picked:
![B31.3 thickness](evidence/PR509-r95/b313-thickness.png)
![B31.3 thickness result](evidence/PR509-r95/b313-thickness-result.png)
B31.3 material design:
![B31.3 material design](evidence/PR509-r95/b313-material-design.png)
![B31.3 material design result](evidence/PR509-r95/b313-material-design-result.png)
AIV, EI D.2.3 loaded and screened:
![AIV](evidence/PR509-r95/aiv.png)
Bolts:
![Short form](evidence/PR509-r95/bolt-short-form.png)
![Detailed friction](evidence/PR509-r95/bolt-detailed-friction.png)
![Installation strength](evidence/PR509-r95/bolt-installation-strength.png)
Empirical weight:
![Empirical weight](evidence/PR509-r95/empirical-weight.png)

## Data gaps on these pages
- Bolts: size, thread geometry and grade stresses (R9.6, another agent); nut factors and friction coefficients have no named source in the repo.
- Empirical weight: type, rating and size now come from the picker of PR 508, merged in from main.
- B31.3: the four allowances are required on main (owner decision, 21 Dec). The drawing shows "c = ?" and "Incomplete" until all four are entered.

## For the owner
The six B31.3, bolt and weight calcs have no validation suite or record, so they do not meet the record standard. A repo test currently asserts that B31.3 thickness has none. My pick: a separate item with published worked examples, because it needs sources, not drawings.

## Next action
R9.7 (main-line LOF into SBC) on top of this branch, then R9.4.

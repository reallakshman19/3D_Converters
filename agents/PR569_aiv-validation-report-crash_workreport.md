# Work report: AIV validation report crash (roadmap R10.13.17)

## Assignment
Live check of PR 567 on main d83b8ed7, Dec 26: pressing "Validation report" on the Acoustic-Induced Vibration page did nothing, and after that no button on the calculations page responded until the page was reloaded.

## Cause
The AIV D.2.3 report (tabs/vibration-aiv-d23-validation.js, added in R10.6) built its own `summary` without the per-basis totals (`byBasis`) that the suite runner gives every other report. The panel's `renderBasisSummary` called `Object.entries(summary.byBasis)` and threw. The click handler had already set the view to "validation", so every later redraw threw too. The fault is older than PR 567: the same throw happens on b39688c.

## Change
- `converters/engineering-calculations/validation/runner.js`: the runner's summary function is exported as `summarizeValidationCases` (no change to what it returns).
- `tabs/vibration-aiv-d23-validation.js`: the D.2.3 report uses that function, so its summary has the same shape as every other report. Status is still PASS only when every case passes.
- `tabs/engineering-calculation-validation-view.js`: a report without per-basis totals draws without basis lines instead of throwing.
- docs/ mirrors updated; importcheck shows no missing files and no mirror differences.
- No calculation, tolerance or expected value changed.

## Tests
- New `tests/aiv-validation-report-panel.test.mjs`: 3 pass on the branch, 3 fail without the fix.
- `tests/r10-6-aiv-validation-panel.test.mjs`: the exact summary check now picks the five existing fields and adds a check on the per-basis totals (4 of 4 published cases). Expected values unchanged.
- Engineering test set (416 files): 2,661 tests, 2,651 pass, 7 fail, 3 skipped. The same 7 fail on main d83b8ed7: six CL-A1 R04c-R09 files that need the drawing source in the environment, and the B31.3 preview wall audit controller. PASS for this change; the 7 are NOT caused by it.
- Browser check on the branch: NOT_RUN (no headless browser here). The live site is checked after merge.

## Highest risk
Another page that reads `report.summary` exactly. Searched tabs/: only the print ledger reads it, through `report.summary?.passedCases` and `cases`, which are unchanged.

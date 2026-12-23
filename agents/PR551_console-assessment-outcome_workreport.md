# Work report: console shows the canonical assessment outcome again (old failures on main)

Assignment: owner, 23 Dec 2026, "You take the failures". One cause: the 11 Sep squash merge e16fe79f (#753) was built on an older base and, landing after #760 and #765, removed the console's canonical assessment outcome.

## Real defect
engineeringResultLabel ignored result.assessment.outcome. Checked on main with PIPE.THERMOWELL.STRESS:
- ASME PTC 19.3 TW worked example (every check PASS, in-line resonance N/A): the console said CALCULATED.
- Same thermowell at 3x velocity (outcome INDETERMINATE: frequency limit exceeded): the console said FAIL.

## Fix
- New tabs/engineering-calculation-console-assessment.js (121 + 22 lines, functions under 40 lines): the #760/#765 view model (execution status kept separate from the engineering outcome), check normalisation, audit manifest, and the outcome banner ("No top-level acceptance decision ... Numerical execution is not an engineering PASS", "Assessment indeterminate ...").
- engineeringResultLabel / engineeringResultKind use that outcome. A run that failed reads NOT AVAILABLE; its error codes still show in the error banners.
- Results tab: the banner, an "Assessment outcome" card (was "Status"), a "Disposition" card when the calculator gives one, "Execution" shows COMPLETED/FAILED and the id moves to "Execution ID". The R9.5 plain result line and steps are unchanged.
- Docs mirrors copied for the three console files. The presentation test calls renderResults with today's argument order (result, validation, definition), set by R9.5.
- After the fix: thermowell ASME example reads PASS, the 3x-velocity case INDETERMINATE.

## Retired tests (owner decision, 23 Dec 2026: "Retire those tests")
The same squash removed features that are not coming back. Nine tests that covered only those features are removed:
- engineering-calculation-console-model.test.mjs: startup selection, structured mill-tolerance editor, family disclosure, tab keyboard navigation, field ARIA error descriptions, ARIA tablist with audit export, object-editor stylesheet (7 of 17).
- engineering-calculation-console-json-guidance.test.mjs: structured basis editor, "example values are not defaults" note (2).
The other 10 console-model tests now load and pass: drafts, typed parser, request building, batch parsing, result label, view model, audit manifest, results renderer, invalidation. One of them, like the presentation test, now calls renderResults with today's argument order.

## Follow-up found while doing it
With an assessment that states no outcome, normalisation fills in NOT_ASSESSED, so a failed check was shown as NOT ASSESSED. The console now uses the calculator's outcome only when it states one (outcome, pass or an outcome status) and otherwise lets the checks decide, so a failed check reads FAIL.

## Results
- engineering-calculation-assessment-outcome + console-assessment-presentation + engineering-pipe-bolt-weight-drawings: PASS 27 of 27.
- Console model + JSON guidance: PASS 14 of 14. Full engineering test set on this branch: 23 failures left, all handled by PRs 547-550.

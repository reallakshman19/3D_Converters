# Work report: R10.6 AIV in the one-click validation panel

## Assignment
Show AIV in the console's validation panel with the 3 published EI cases (D.2.3), like the other calcs, instead of only
through its own script. The owner's AIV workbook is left out for now. No other branch or open PR did this.

## Change
- New `tabs/vibration-aiv-d23-validation.js` (233 lines, functions under 40 lines): the D.2.3 product-path run and the
  EngineeringValidationReport, moved from `scripts/run-aiv-d23-product-path-validation.mjs` and
  `scripts/lib/aiv-d23-validation-report.mjs` with no change to any check, value or tolerance, so the browser can run them.
  Both scripts now re-export from it (the records schematic stays in `scripts/lib`).
- `converters/engineering-calculations/validation/index.js`: `registerValidationReportBuilder()` for a calc whose
  benchmark cannot run through the suite runner; `hasValidationReport` and `buildValidationReport` use it.
- `tabs/engineering-calculation-validation-controller.js` imports the AIV module, which registers its builder.
- `tabs/engineering-calculation-console-view.js`: AIV opens its own workspace, so the "Validation report" button now shows
  the report in place of the workspace, with "Back to the AIV workspace".
- Docs mirrors copied byte-identical (docs build loads 246 modules, none missing). New test
  `tests/r10-6-aiv-validation-panel.test.mjs`.

## Results
- Receipt and report before and after the move: byte-identical JSON.
- New test 5 of 5 PASS: 3 published cases, 19 checks, all PASS; receipt 25 of 25.
- Engineering, AIV and validation tests (312 files): 2026 tests, 2025 pass, 0 fail, 1 skipped.
- Browser: NOT_RUN.

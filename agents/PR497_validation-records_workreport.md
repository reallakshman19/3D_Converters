# PR 497 work report: validation records (R2.1 to R2.4)

## Recovery first
- Branch: `feat/eng-calc-validation-records`, stacked on PR 496 (`feat/eng-calc-ux-validation-overhaul`, head 92ec149). Merge 496 first.
- Roadmap: Claude Doc "Roadmap and professional rework of EI and misc calcs", items R2.1 to R2.4. Next: R2.5 (FIT and AIV records), then R3 split of PR 494.
- Rebuild records: `node scripts/build-validation-records.mjs --revision <sha>`. Never `rm -rf ValidationRecords`: the folder holds other tracked evidence; delete only `ValidationRecords/EngineeringCalculations/<calc>` if needed.
- Merge waits for the owner's explicit yes.

## Done
- Dependency-free PDF writer and SVG schematic renderer under `converters/engineering-calculations/validation/records/`.
- Per-case record: 01 Inputs (meta, inputs as entered and canonical, illustration), 02 Calculation (steps, tolerances), 03 Results (source vs app, difference, tolerance, status, scope, disclaimer). Tested revision in every footer.
- Project file `EngineeringValidationCase.v1` with request inputs and expected rows; loads back through Open project file.
- 269 committed records for the 10 suites; manifest `index.json` per calc.
- UI: View record, Download record PDF, Download project file per case; Open project file in the toolbar. docs/ mirrors copied byte-identical.

## Checks
- PASS: `tests/engineering-validation-records.test.mjs` 9/9 (includes FAIL-row falsifier and stale-record falsifier).
- PASS: engineering/vibration/hazard/app subset 1537 tests, 87 failures identical to main, 0 new.
- PASS: validation suites 269/269.
- PASS: PDFs inspected by text extraction and page images.
- NOT_RUN: real-browser click-through (no Chromium available).

## Known limits
- Schematic text uses Helvetica widths, so long labels are shifted to stay inside the frame rather than wrapped.
- Records in the app say "live run in this app session" instead of a commit, because the browser does not know the deployed commit.

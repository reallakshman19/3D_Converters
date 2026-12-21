# PR 497 work report: validation records (R2.1 to R2.5)

## Recovery first
- Branch: `feat/eng-calc-validation-records`, stacked on PR 496 (`feat/eng-calc-ux-validation-overhaul`, head 92ec149). Merge 496 first.
- Roadmap: Claude Doc "Roadmap and professional rework of EI and misc calcs", items R2.1 to R2.5. Next: R4.1 basis-to-DB prefill contract, then R3 split of PR 494.
- Rebuild records: `node scripts/build-validation-records.mjs --revision <sha>`. Never `rm -rf ValidationRecords`: the folder holds other tracked evidence; delete only `ValidationRecords/EngineeringCalculations/<calc>` if needed.
- Merge waits for the owner's explicit yes.

## Done
- Dependency-free PDF writer and SVG schematic renderer under `converters/engineering-calculations/validation/records/`.
- Per-case record: 01 Inputs (meta, inputs as entered and canonical, illustration), 02 Calculation (steps, tolerances), 03 Results (source vs app, difference, tolerance, status, scope, disclaimer). Tested revision in every footer.
- Project file `EngineeringValidationCase.v1` with request inputs and expected rows; loads back through Open project file.
- 269 committed records for the 10 suites; manifest `index.json` per calc.
- UI: View record, Download record PDF, Download project file per case; Open project file in the toolbar. docs/ mirrors copied byte-identical.

## R2.5 FIT and AIV
- FIT suite `VIB.FIV.FLOW_TURBULENCE`, 18 cases: 8 PUBLISHED against the EI D.2.1 Step 5 table (printed p. 180 of the EI worked examples PDF) and 10 ORACLE against the Veridian .eit. Fixture `tests/fixtures/ei-aviff-veridian-fit-cases.json` from `scripts/extract-eit-fit-fixture.mjs`, which refuses an .eit that does not match blob aaf3afe2.
- EI tolerances: 0.5 % on rho v^2 and Fv (EI prints rounded integers that differ from exact arithmetic on its own stated pipe IDs by up to 0.4 %; inputs here are the .eit pipe sizes) and 3-decimal rounding plus 0.5 % on LOF. Largest: line 7 LOF 0.3392 vs 0.338.
- FIT schematic (span between two supports) and step breakdown (ID, v, rho v^2, support category, Fv correlation, LOF) added.
- AIV: `scripts/lib/aiv-d23-validation-report.mjs` turns the live D.2.3 product-path run into a report (3 cases, 19 published comparisons; contract checks stay in tests). Records under `ValidationRecords/EngineeringCalculations/VIB.AIV.ACOUSTIC/`; project files marked not loadable in the calculator form.
- Runner: deviation now reported absolute when |expected| < 1, matching the tolerance rule (was a misleading relative %). No test depended on the old form.

## Checks
- PASS: `tests/engineering-validation-records.test.mjs` 13/13 (FAIL-row, stale-record and FIT 5 % falsifiers).
- PASS: engineering/vibration/hazard/app subset 1542 tests, 87 failures identical to main, 0 new.
- PASS: validation suites 287/287 (269 + FIT 18), plus AIV D.2.3 3/3.
- PASS: PDFs inspected by text extraction and page images.
- NOT_RUN: real-browser click-through (no Chromium available).

## Known limits
- Schematic text uses Helvetica widths, so long labels are shifted to stay inside the frame rather than wrapped.
- Records in the app say "live run in this app session" instead of a commit, because the browser does not know the deployed commit.

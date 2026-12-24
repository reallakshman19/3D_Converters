# Work report: R10.9 slug workbook values at full precision

## Assignment
Roadmap R10.9 (slug part): check the slug time-history workbook cases at full precision instead of the
whole numbers transcribed in PR 494. Numbers only: no company, client, project, person, tag or line names,
document numbers or file names from the workbook go into the repository.

## What changed
- `tests/fixtures/slug-benchmark-cases.json` (and its docs/ copy): the two Rev A cases (long slug, short slug,
  7 bends each) now hold the workbook cells at full double precision for W, both components, tn1 to tn4,
  ramp time and full-load time. `wDisplayed` became `totalForceN`.
- `converters/engineering-calculations/validation/suites/vibration-slug.js` (and its docs/ copy): every
  Rev A check is now 1e-9 relative (was half a unit on W and the times). tn2, tn3, ramp and full-load time
  are now checked on every bend, not only bend 1. ITHACA, DLF and hand cases are unchanged.
- `ValidationRecords/EngineeringCalculations/VIB.SLUG.TIME_HISTORY/`: records rebuilt with
  `node scripts/build-validation-records.mjs --only VIB.SLUG.TIME_HISTORY`.

## How the values were read
The workbook was read cell by cell with xlrd (no macros run). It carries no confidential or restricted marking; only numbers were taken from it. Two copies of the Rev A file were byte-for-byte
equal in content. Before replacing, each old whole-number value was checked to be within half a unit of the
new cell value. The app reproduces every cell exactly (largest relative difference 0).

## Results
| Check | Result |
| --- | --- |
| Slug suite, 11 cases | PASS (11/11) |
| tests/vibration-slug-loads + validation-reports tests | PASS (40/40) |
| tests/engineering-* and tests/vibration-* (1865 tests) | PASS (1864 pass, 0 fail, 1 skipped) |
| After syncing with main (43ab20a2): wide set plus the CI test list (2575) | PASS (2572 pass, 0 fail, 3 skipped) |
| docs/ mirrors byte-identical | PASS |
| Browser check of the record PDFs | NOT_RUN (no browser here) |

## Tolerances
Tightened only: half a unit became 1e-9 relative on the Rev A cases. Nothing was loosened.

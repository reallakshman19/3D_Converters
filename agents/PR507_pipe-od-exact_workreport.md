# Work report: R9.9 exact pipe outside diameters

Assignment: the owner chose "Fix the ODs" on 22 Dec. Size picks used the pipe master's OD(mm) column, which is rounded to whole mm (NPS 6 = 168, NPS 2 = 60).

## Change
- `catalog/pipe-catalog.js`: new `exactOutsideDiameter(nps)` returns the master's OD(in) value x 25.4 (3 decimals) with its source. `listPipeSizes`, `listPipeSchedulesForNps` and `lookupPipeDimensions` use it; the bore follows from it.
- NPS 2: the master's inch column reads 1.9 in (the NPS 1-1/2 value). Corrected to the published 2.375 in, citing NRC ADAMS ML12090A666 (ASME B36.10 steel pipe dimensions, https://www.nrc.gov/docs/ML1209/ML12090A666.pdf). A test fails if the master is fixed, so the correction can be dropped then.
- Guard: if a size's inch value and whole-mm value disagree by more than 0.5 mm and no correction is listed, the whole-mm value is kept and the source says so.
- `catalog/piping-class-prefill.js`: the fallback OD for non-standard schedules uses the same exact OD.
- The shared pipe wall master (converters/pipe-wall-master, docs/Masters TSV) is not changed; XML-CII and FIT geometry checks that read it directly keep their behaviour.

## Results
| Check | Result |
| --- | --- |
| tests/engineering-pipe-od-exact.test.mjs (new) | PASS 4/4 |
| Prefill tests (console, B31.3, piping class) with updated OD expectations | PASS 25/25 |
| 521 tests across prefill, console, pipe wall, FIT, surge, slug, blast, B31.3 | Same 16 failures before and after; the only new failures were the 7 OD expectations, now updated |
| Validation reports, records, core, basis prefill (56 tests) | Same 4 failures before and after |
| Full engineering subset | eng-calc-test-set workflow on the PR |
| Browser | NOT_RUN (browser download refused by network settings) |

## For the owner
The pipe master file itself still has whole-mm ODs and the NPS 2 inch typo. Fixing the master is a separate change, because XML-CII reads it too.

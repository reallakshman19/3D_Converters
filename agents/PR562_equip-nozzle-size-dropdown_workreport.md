# Work report: R4.2 nozzle size picked from a list on the equipment pages

## Assignment
Roadmap R4.2 (equipment part): on the NEMA SM 23, API 617 and API 610 pages, fill typed inputs from data already in
the repository, with the source named, and keep every filled value open to the user's override.

## What changed
- New `tabs/engineering-nozzle-size-options.js`: the size list for each page.
  - API 610: only the sizes its Table 5 tabulates (`API610_NOMINAL_SIZES`), since the calc refuses any other.
  - NEMA SM 23: the NPS list of the pipe master (ASME B36.10M / B36.19M).
  - API 617: the DN list of the pipe master.
- `tabs/engineering-nozzle-table-editor.js`: the size cell of each nozzle row is now a dropdown. Its tooltip names
  the source. A size that is not on the list (from an import, a preset or the raw JSON) stays selected and is
  marked as typed, so nothing is lost; the raw JSON drawer still takes any value.
- New `tests/r4-2-nozzle-size-dropdown.test.mjs`, added to `scripts/ci/eng-calc-extra-test-files.txt`.
- docs/ copies of both tab files.

## What stays typed on these pages, and why
| Input | Why it stays typed |
| --- | --- |
| Nozzle tag | A name from the user's drawing |
| Nozzle position (X, Y, Z) | Equipment layout from the vendor drawing |
| Forces and moments | Results of the piping stress model |

The axis and factor preset already fills the model axes, the arrangement and the multiplier.

## Results
| Check | Result |
| --- | --- |
| New test (8 tests) | PASS |
| Equipment registry tests | PASS (81 with the new test) |
| engineering, equipment, r4 and r10 tests (365) | PASS, 0 fail |
| docs/ mirrors byte-identical | PASS |
| New file under 300 lines, functions under 40 lines | PASS |
| Page looked at in a browser | NOT_RUN (no browser here) |

## Calc results
Unchanged: only the way the size is entered changes.

# Work report: R10.10 B31.3 Chapter IX suites, records and drawings

## Assignment
Roadmap R10.10: validation suites, records and drawings for the B31.3 Chapter IX pages, on the 2025 edition
(the owner's pick). Use the published 2023-edition example only where the clause can be shown unchanged;
otherwise leave it out and say so.

## What changed
- New `converters/engineering-calculations/validation/suites/pipe-b313-chapter-ix.js`: six suites, registered in
  `validation/index.js`:
  - Straight pipe pressure, benchmark mode and engineering review: 5 hand cases (required wall, no allowances,
    provided wall pass and fail, a round trip where the rating at the required wall equals P) and 3 refusals.
  - Wall state, benchmark mode and engineering review: 2 hand cases (new pipe, pipe in service) and 3 refusals.
  - User-calculated KD-3 fatigue and its review: 2 hand cases with a 2025-edition basis (Salt cross-check,
    Miner usage below and above 1) and 1 refusal.
- New `tabs/engineering-schematics/b313-chapter-ix-schematic.js`: drawings for the six pages (wall build-up with
  provided wall, wall state from new to end of life and from the measured wall, pressure cycle with usage bar).
- Records built for all six under `ValidationRecords/EngineeringCalculations/PIPE.B313.CH9.*`.
- `tests/engineering-calculation-validation-reports.test.mjs`: the six suites added to its list with their case counts.
- New `tests/r10-10-chapter-ix-validation.test.mjs`, added to `scripts/ci/eng-calc-extra-test-files.txt` so CI runs it.
- docs/ copies of every changed file under converters/ and tabs/.

## Left out
- The published worked example (ASME PVP2025-154710) is to the VIII-3 2023 edition. No 2023 or 2025 code text
  is available here to show its clauses are unchanged, so it is not used.
- The two basis-package pages (resolve basis, straight pressure from basis) need governed master packages; no
  suite was added for them.
- The clause text of the 2025 edition was not checked: the hand cases check the equations as coded.

## Results
| Check | Result |
| --- | --- |
| Six new suites, 32 cases | PASS (32/32) |
| tests/r10-10-chapter-ix-validation | PASS (15/15) |
| engineering, b313, hp-piping, r9, r10 and vibration tests (2394) | PASS (2393 pass, 0 fail, 1 skipped) |
| After syncing with main (43ab20a2): wide set plus the CI test list (2596) | PASS (2593 pass, 0 fail, 3 skipped) |
| docs/ mirrors byte-identical | PASS |
| New files under 300 lines, functions under 40 lines | PASS |
| Drawings looked at in a browser | NOT_RUN (no browser or SVG renderer here) |

## Tolerances
New cases use 1e-12. No existing tolerance changed.

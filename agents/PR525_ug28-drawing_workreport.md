# Work report: UG-28 drawing shows the allowable pressure in MPa

Assignment: owner request of 2026-12-22, PR 525 (draft). Base: main c5ad847.
Criticality: ENGINEERING_CRITICAL (it displays a calculated result). No calculation, input, unit or tolerance changes.
Status: done. Waits for the owner's review and merge decision.
Overlap: SAFE. No other open PR on this repository edits `pipe-schematic.js`.

## Cause and change
`allowableExternalPressure` leaves the calc in MPa (`adapters/pipe-external-pressure.js:63`). `renderExternalPressureSvg` divided it by 1e6 as if it were Pa, so the badge always read 0.00.

| File | Change |
| --- | --- |
| `tabs/engineering-schematics/pipe-schematic.js` and its docs mirror | No division; four significant digits; amber badge on a failed check; diameter label moved clear of the pipe; Factor B method in words |
| `tests/engineering-schematics-svg.test.mjs` | New test |
| `agents/screenshots/ug28-drawing/` | Drawing after a pass and a fail |

## Validation
| Check | Status | Expected value from |
| --- | --- | --- |
| Drawing shows 0.1022 MPa for LIGO/PSI 1996 spool B-5 | PASS | Printed 14.8162 psi, within half the last digit shown |
| Same test on the old drawing | FAIL, as it should (shows 0) | |
| NPS 6 Sch 40, A333 Gr 6 at 180 °C, in the browser: pass at 0.1013 MPa, fail at 5 MPa | PASS, by inspection | |
| Nearby tests | 10 FAIL, the same 10 fail on main c5ad847 | |
| docs mirror identical | PASS | |

Data gaps: none touched. Highest risk: none known; only the drawing changes.
EXACT_NEXT_ACTION: owner reviews and decides on the merge.

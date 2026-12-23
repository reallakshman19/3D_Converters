# Work report: PR __N__, R3 validation suites for B31.3 wall thickness and bolts

Assignment: the owner asked on 23 Dec 2026 to start B31.3 and bolts, leaving weight topics out.
Class ENGINEERING_CRITICAL (test evidence). MERGE_AUTHORITY = OWNER_ONLY. Branch `claude/amazing-lovelace-3faxwa`, base main `bb18fef64`.

## Change
Tests and records only. No kernel, adapter, factor, default or tolerance in the app changed.
- Five new suites in `converters/engineering-calculations/validation/suites/` (docs copies identical), registered in `validation/index.js`.
- `tests/engineering-calculation-validation-reports.test.mjs`: five case counts added; the "has no report" example is now
  `ESTIMATION.WEIGHT.EMPIRICAL`, because `PIPE.B313.THICKNESS` has a report now.
- Records for the five calculations under `ValidationRecords/EngineeringCalculations/`, tested revision `825da2ed3`.

## Sources and what each one proves
| Calculation | Cases | Published source | Compared | Supplied here, not printed in the source |
| --- | --- | --- | --- | --- |
| PIPE.B313.THICKNESS | 1 published, 4 hand, 3 refusal | INL/JOU-23-74807 Rev. 2 | t = 0.329 mm | E = 1, W = 1, Y = 0.4 (lost in the PDF) |
| PIPE.B313.MATERIAL_DESIGN | 1, 3, 4 | same tube, TP304 from the app's table | S = 20,000 psi, t | same; the paper has A269 tube, the app A312 pipe |
| BOLT.PRELOAD_TORQUE.SHORT_FORM | 2, 1, 3 | SAND2008-0371 App. C; NUREG/CR-3853 p. 33 | 1,800 in-lbf; preload = 6.7 T | K = 0.2 for the ratio |
| BOLT.TORQUE.DETAILED_FRICTION | 8, 1, 3 | NUREG/CR-3853 Table 5, all 7 cases, and the frictionless value | preload / torque | pitch diameter 0.6850 in (NBS H28), nut-face radius 0.46875 in |
| BOLT.STRENGTH.INSTALLATION_AXIAL_TORSION | 1, 3, 2 | SunCam course 307 section 4.1, a plain round bar | axial and twist stress | the combined stress is worked from the printed Mohr's circle |

Expected values are the printed ones, with half of the last printed digit as tolerance. Hand values were worked in Python outside the app.

## Limits to know
- Friction: the report's equation is a simplified form of the app's. With the radii above it gives 6.87 for case 3 (printed 6.8);
  the app gives 6.84. The match in the last digit depends on the supplied radii.
- No published bolt example with a printed combined stress was found.
- The B31.3 source uses the 2016 edition; the app names the 2024 edition.
- The B31.3 material table stays the owner's screening data. Only S for TP304 at room temperature is confirmed by a published source.

## Results
| Check | Result |
| --- | --- |
| Five suites, 40 cases | PASS 40/40 |
| tests/engineering-calculation-validation-reports.test.mjs | PASS 31/31 |
| Six deliberate faults in the kernels (W dropped, PY sign, flank angle, thread denominator, von Mises 4, K max) | PASS, each one caught, then restored |
| Five new record folders match a fresh build | PASS |
| 61 engineering, B31.3 and bolt test files, against main | 14 fail on both, the same 14; none new |
| Suites run in Chromium | PASS 40/40 (validation panel only, not the full page) |
| Full test set | NOT_RUN locally; left to the eng-calc-test-set workflow |

Found, not changed: 57 of the 57 committed PDF records of PIPE.EXTERNAL_PRESSURE.CHECK are out of date on main (its drawing text changed).
This makes the "committed records" test fail on main and stop before it reaches later calculations.

EXACT_NEXT_ACTION: owner reviews and decides on the merge.

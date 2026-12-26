# Work report: CL-A1 Design tab, drawing bolt and its source, FEA cap note, drawing torque check (roadmap R10.14)

## Assignment
Browser check 26 Dec 2026: at NPS 12 the CL-A1 Design tab showed 461.252 MPa in the bolt (205 % of the 225 MPa
screen) while the FEA tab showed the drawing M12 capped at 225 MPa. Owner decision 26 Dec 2026 (answer "Drawing M12"):
the clamp drawing's bolt governs at NPS 12. Make the Design tab use the drawing bolt there, show the bolt's source on
the page, give the Design tab results before and after, check the drawing torque against its bolt, and warn on the
page (without changing a value) if that torque reaches a result.

## Finding: the Design tab already used the drawing M12
The browser-check report said the Design tab used an M16. That was wrong: the M16 on the page is torque calc 0014's
own bolt, printed in the historical pressure trial's comparison line ("Bolt diameter (mm): current 12, historical 16").
The Design tab's bolt is linked to the built-in R50 drawing table (Rev 02 row 11): M12 x 45 in a 14 mm hole, tensile
stress area 84.27 mm². The two tabs differ in how they load that same bolt:
| | Design tab | FEA tab |
|---|---|---|
| Bolt | M12 (drawing) | M12 (drawing) |
| Force per bolt | 38,868 N = 0014 row 41 / 2, from 0014's 3 MPa installation target, uncapped | 17,155.7 N = 225 MPa x 76.25 mm² minor area, capped as 0014 does for its DN300 column (note B52) |
| Bolt stress | 461.25 MPa on the 84.27 mm² stress area, 205 % of the 225 MPa screen (flagged as exceeding) | 225 MPa on the minor area |
| Torque per bolt (0.2 F d) | 93.3 N·m | 41.2 N·m |
| Strip stress | 3 MPa target | 1.324 MPa, fails 0014's 1.5 MPa (88 %) |
Both reach the same conclusion (the M12 cannot carry 0014's force within 225 MPa). No Design tab value changes.

## Changes
- New `converters/engineering-calculations/supports/cl-a1/design-bolt-rows.mjs` (named exports, under 80 lines):
  bolt in words with source (`M12 × 45 mm in a 14 mm hole, from clamp drawing STD-00-000000-MP-4337-00001-0022, Rev 02
  standard table row 11`, or `M16, entered by you` for a manual bolt); the 225 MPa screen in words; a note pointing to
  the FEA tab's capped result when the drawing bolt exceeds the screen; a drawing torque check.
- `empirical-view.mjs`: the per-split bolt tables use those rows, so "Split 1 historicalScreen [object Object]"
  (browser fault R10.13.5) is gone; the FEA note and the torque warning show under the bolt tables.
- `workspace.mjs`: passes the case state to the Design results view.
- `linked-inputs.mjs`: the comparison line now says the drawing bolt is used and 0014's own bolt is for comparison only.
- `fea-master-ear-bolt.mjs`: the cap note says "as torque calc 0014 does for its DN300 column" (fault R10.13.8: it read
  as if NPS 10 and 14 were DN300).
- docs mirrors updated. Backups #1726-#1729.

## Design tab, NPS 12, before and after
| Row | Before | After |
|---|---|---|
| Split 1 bolt | not shown | M12 × 45 mm in a 14 mm hole, from clamp drawing -0022, Rev 02 standard table row 11 |
| Split 1 target force per bolt (N) | 38868 | 38868 |
| Split 1 target torque per bolt (N·m) | 93.2832 | 93.2832 |
| Split 1 tensile stress (MPa) | 461.2516 | 461.2516 |
| Split 1 historicalScreen | [object Object] | 225 MPa, torque calc 0014 G50 and note B52 (a workbook screen, not a grade allowable): 205 % of it |
| FEA cross-reference | none | FEA tab caps at 17155.7 N per bolt, 41.2 N·m; strip stress 1.324 MPa fails 1.5 MPa |
| Drawing torque warning | none | 375 N·m on M12 at nut factor 0.2: 156,250 N preload, 1,854 MPa on 84.3 mm², 824 % of the 225 MPa screen |

## Drawing torque check (drawing table torque, 0014 nut factor 0.2, tensile stress area)
| NPS | Torque N·m | Bolt | Preload N | Stress MPa | % of 225 MPa |
|---|---|---|---|---|---|
| 0.5-2 | 25 | M12 | 10,417 | 124 | 55 |
| 3 | 35 | M12 | 14,583 | 173 | 77 |
| 4 | 60 | M12 | 25,000 | 297 | 132 |
| 6 | 130 | M12 | 54,167 | 643 | 286 |
| 8 | 215 | M12 | 89,583 | 1,063 | 472 |
| 10 | 310 | M12 | 129,167 | 1,533 | 681 |
| 12 | 375 | M12 | 156,250 | 1,854 | 824 |
| 14, 16 | 375 | M20 | 93,750 | 383 | 170 |
| 18 | 500 | M20 | 125,000 | 511 | 227 |
| 20 | 635 | M20 | 158,750 | 649 | 288 |
| 24 | 935 | M24 | 194,792 | 553 | 246 |
| 30 | 1,230 | M24 | 256,250 | 727 | 323 |
| 36 | 1,400 | M24 | 291,667 | 827 | 368 |
| 42 | 2,560 | M30 | 426,667 | 761 | 338 |
| 48 | 2,950 | M30 | 491,667 | 877 | 390 |
The drawing torque reaches no design result: it appears as a reference (catalogue preview, drawing applicability)
and in the torque sensitivity table. The warning is shown wherever the Design tab shows the bolt and the drawing
torque exceeds the screen (NPS 4 and up). The built-in drawing table is Rev 02; the package copy is Rev 01, and its
torque and bolt columns are the same for NPS 2-48.

## Other sizes
The Design tab bolt matches drawing -0022 at every size in the built-in table (M12 NPS 0.5-12, M20 14-20,
M24 24-36, M30 42-48). Nothing changed at other sizes.

## Tests
| Check | Result |
|---|---|
| tests/cl-a1-design-bolt-rows.test.mjs (5 tests: NPS 12 source and unchanged numbers, no object values, FEA note, no note within the screen or for a manual bolt, torque warning values) | PASS |
| Engineering CI test set plus all tests/cl-a1*.test.mjs | 2,592 tests, 2,583 pass, 6 fail, 3 skipped. The 6 (r04c, r05, r06, r07, r08, r09) need the R50 source path in env vars and fail on main the same way. |
| The 16 env-dependent CL-A1 scripts, with the embedded R50 source as CL_A1_B1/EMP02/EMP03_SOURCE, main vs branch | Identical pass/fail pattern (9 pass, 7 fail on both) |
| docs mirror and import check | PASS: 145 files, 0 missing, 0 mirror diffs |
| Browser check of the branch | NOT_RUN (Pages serves main only; no headless browser here) |

## EXACT_NEXT_ACTION
Rename this report once the PR number is known; owner to raise the drawing torque with the drawing's owner.

# Work report: PR 530, R7.2 CL-A1 bolt force per ear from torque calc 0014

Assignment: the owner said "ok proceed" on 23 Dec 2026 to filling CL-A1's bolt force per ear from workbook
STD-00-000000-CX-1206-00001-0014 (sheet `Clamped Shoe p1&2`), reading row 41 as the force in each bolt.

## Source check (read from the owner's Drive copy, 23 Dec 2026)
- Row 41 formula in every DN column is `=<col>11*<col>18*<col>36` (OD × clamp width × 3 MPa); row 42 is `=<col>41/<col>38`
  (one bolt's minor area), although row 20 lists 2 bolts up to DN350 and 4 from DN400.
- DN columns P to AC (25 to 600) and AF to AI (700, 800, 1050, 1200). The sheet's ODs are its own (DN150 159 mm,
  DN250 267 mm); the listed force is used as written.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs` (new): per-DN rows with cell letters; `earBoltForce(nps, holeDiameter)`.
- `fea-master-r50.mjs`: under the ear strip choice, fills localFy = row 41 force, localFx = 0, localM = 0, each with its source.
- `fea-master-ear.mjs`: gap notes for a size with no column and for the planar perforated-ear loads.
- `INPUT_BASIS.md`: reading, cell references, NPS to DN map, hole mismatch, superseded .xls not used.

## Bolt size against drawing -0022 hole G
| NPS | 0014 bolt | Hole G | Fits |
| --- | --- | --- | --- |
| 1, 1-1/2 | M8, M10 | 14 | yes |
| 2, 3 | M12 | 14 | yes |
| 4, 6, 8, 10, 12 | M16 | 14 | **no**, flagged in the fill |
| 14, 16, 18, 20 | M20 | 22 | yes |
| 24 | M24 | 26 | yes |
| 42, 48 | M24 | 33 | yes |
| 1/2, 3/4, 30, 36 | none (no 0014 column) | 14 / 26 | no force filled |

## Not filled, on purpose
The perforated-ear joint is planar in the ear plane; the clamp force acts through the ear thickness, so joint
loads and hole bearing stay blank as a gap. For 4-bolt sizes the fill applies the listed force to the ear once;
the drawing's bolts per ear were not checked.

## Results
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs (new) | PASS 4/4 |
| tests/cl-a1-fea-ear-fill.test.mjs (updated; filled NPS 8 strip solves) | PASS 4/4 |
| tests/cl-a1-fea-master.test.mjs (mirror list) | PASS 6/6 |
| All cl-a1 tests | 6 failures (r04c to r09), the same 6 as on main |
| Browser | NOT_RUN |

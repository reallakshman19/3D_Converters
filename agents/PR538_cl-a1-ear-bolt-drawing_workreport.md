# Work report: PR 538, R7.3 CL-A1 ear bolt from drawing -0022, force per ear from 0014

Assignment: the owner asked on 23 Dec 2026 to research and fix the open M16-bolt-in-14-mm-hole item (NPS 4 to 12).

## Sources read (owner's Drive copies, 23 Dec 2026)
- Clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table, column BOLTS DIA x Lg: M12 x 45 for NPS
  1/2 to 12, M20 x 120 for 14 to 20, M24 x 145 for 24 to 36, M30 x 145 for 42 and 48. Hole G 14, 22, 26, 33 mm.
- Torque calc STD-00-000000-CX-1206-00001-0014, sheet `Clamped Shoe p1&2`, formulas: row 38
  `=VLOOKUP(DN,...,4)*row20` (one bolt's minor area × number of bolts), row 41 `=row11*row18*row36`,
  row 42 `=row41/row38`. G50 "[must be less than 225 MPa]", note B52 "75% of proof stress".

## Findings
1. The drawing is consistent with itself: each listed bolt passes its hole G with about 2 to 3 mm clearance.
   0014's row 19 bolt does not match the drawing at NPS 1, 1-1/2, 4 to 12, 42 and 48.
2. Row 38 is the minor area of all the bolts, so row 41 is the force carried by all the clamp's bolts and row 42
   is the stress in each bolt. PR 530 read row 38 as one bolt's area and put all of row 41 on one ear, twice the
   force. Each ear holds one side's bolts, so the force on one ear is row 41 / 2.
3. With the drawing's bolts, the stress in one bolt from 0014's clamp force is above 0014's 225 MPa criterion at
   NPS 10 (M12, 420 MPa), NPS 12 (M12, 510 MPa) and NPS 14 (M20, 245 MPa). This needs the drawing owner.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs`: drawing bolt per NPS with its table row; force on one ear = row 41 / 2;
  force in one bolt = row 41 / row 20; bolt stress on the drawing bolt and on 0014's bolt (ISO 724 minor area);
  notes `boltFit` (drawing bolt vs hole) and `boltStress` (above 225 MPa).
- `fea-master-r50.mjs`: pushes those notes as gaps; message says "bolt force on one ear".
- `INPUT_BASIS.md`: corrected reading, drawing bolt, stress check.
- Tests: `cl-a1-fea-ear-bolt.test.mjs` rewritten (reproduces 0014 row 42 per bolt at DN25, 100, 150, 200, 350);
  `cl-a1-fea-ear-fill.test.mjs` NPS 8 ear force 16,432.5 N, no bolt note.

## Results
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs | PASS 6/6 |
| tests/cl-a1-fea-ear-fill.test.mjs | PASS |
| tests/cl-a1-fea-master.test.mjs (mirrors) | PASS |
| All 37 cl-a1 test files | 6 failures (r04c to r09), the same 6 as on main |
| Browser | NOT_RUN |

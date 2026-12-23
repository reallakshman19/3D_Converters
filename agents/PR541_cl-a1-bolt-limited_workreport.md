# Work report: PR 541, R7.4 CL-A1 ear bolt force capped at 0014's bolt limit, strip stress check

Assignment: the owner asked on 23 Dec 2026 to settle the CL-A1 ear bolt stress at NPS 10 to 14 instead of leaving it
for the drawing owner.

## Method (from torque calc STD-00-000000-CX-1206-00001-0014, sheet Clamped Shoe p1&2)
- Bolt criterion 225 MPa (G50; note B52, 75 % of proof stress).
- Note B52 is 0014's own method for DN300: size the bolt force at 225 MPa, then back-calculate the clamp strip stress
  and require it to exceed the maximum static stress. Applied here to the drawing -0022 bolts wherever row 41 would
  exceed 225 MPa.
- Strip requirement: maximum static stress 1.5 MPa (row 21, J24), which sets 0014's allowable friction loads (rows 29, 34).
- Torque per bolt 0.2 F d (Shigley 8-16, cited by 0014 in J47).

## Results
| NPS | Bolt | Force per bolt | Strip stress | Result |
| --- | --- | --- | --- | --- |
| 10 | M12 | 17,156 N (225 MPa) | 1.606 MPa | PASS |
| 12 | M12 | 17,156 N (225 MPa) | 1.324 MPa | FAIL (88 % of 0014's friction load) |
| 14 | M20 | 50,668 N (225 MPa) | 2.754 MPa | PASS |
All other sizes stay below 225 MPa at 0014's 3 MPa strip stress.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs`: `boltLimit()` caps the force, back-calculates the strip stress, gives the
  torque; notes `boltLimited` and `stripStress` (a FAIL result) replace the old "confirm with the drawing owner" note.
- `INPUT_BASIS.md`: method and the table above.
- `tests/cl-a1-fea-ear-bolt.test.mjs`: bolt limit and strip stress cases.

## Checks
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs, ear-fill, master | PASS 17/17 |
| All 37 cl-a1 test files | 6 failures (r04c to r09), the same 6 as main |
| Browser | NOT_RUN |

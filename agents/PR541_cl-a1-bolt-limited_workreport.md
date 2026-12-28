# Work report: PR 541, R7.4 CL-A1 ear bolt force capped at the bolt limit, strip stress check

> Edited 28 Dec 2026: this report no longer quotes figures from the owner's clamp torque calculation. The page takes
> those values as typed inputs.

Assignment: the owner asked on 23 Dec 2026 to settle the CL-A1 ear bolt stress at NPS 10 to 14 instead of leaving it
for the drawing owner.

## Method
- Where the installation force would stress the drawing -0022 bolt above the bolt stress limit, cap the force in each
  bolt at limit × thread minor area, then work back the clamp strip stress that force gives. The owner's clamp torque
  calculation uses the same method.
- Strip requirement: the strip stress must reach the largest service pressure used for the allowable friction loads.
- Torque per bolt K F d (Shigley 8-16).

## Results
With the calculation's values, the bolt was capped at NPS 10, 12 and 14. NPS 10 and 14 passed the strip check and
NPS 12 failed it. Every other size stayed below the limit.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs`: `boltLimit()` caps the force, back-calculates the strip stress, gives the
  torque; notes `boltLimited` and `stripStress` (a FAIL result) replace the old "confirm with the drawing owner" note.
- `INPUT_BASIS.md`: method and results.
- `tests/cl-a1-fea-ear-bolt.test.mjs`: bolt limit and strip stress cases.

## Checks
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs, ear-fill, master | PASS 17/17 |
| All 37 cl-a1 test files | 6 failures (r04c to r09), the same 6 as main |
| Browser | NOT_RUN |

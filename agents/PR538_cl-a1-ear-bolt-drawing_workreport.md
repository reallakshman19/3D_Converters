# Work report: PR 538, R7.3 CL-A1 ear bolt from drawing -0022, corrected force per ear

> Edited 28 Dec 2026: this report no longer quotes figures from the owner's clamp torque calculation. The page takes
> those values as typed inputs.

Assignment: the owner asked on 23 Dec 2026 to research and fix the open bolt-does-not-pass-the-hole item (NPS 4 to 12).

## Sources read (owner's private copies, 23 Dec 2026)
- Clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02, clamp table, column BOLTS DIA x Lg: M12 x 45 for NPS
  1/2 to 12, M20 x 120 for 14 to 20, M24 x 145 for 24 to 36, M30 x 145 for 42 and 48. Hole G 14, 22, 26, 33 mm.
- The owner's clamp torque calculation workbook: how it works bolt area, clamp force and bolt stress.

## Findings
1. The drawing is consistent with itself: each listed bolt passes its hole G with about 2 to 3 mm clearance.
   The calculation's own bolt does not match the drawing at several sizes.
2. The calculation's clamp force is carried by all the clamp's bolts together. PR 530 put all of it on one ear, twice
   the force. Each ear holds one side's bolts, so the force on one ear is half of it.
3. With the drawing's bolts, the bolt stress from that force is above the calculation's own criterion at NPS 10, 12
   and 14. This needs the drawing owner.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs`: drawing bolt per NPS with its table row; force on one ear = half the clamp
  force; force in one bolt; bolt stress on the ISO 724 minor area; notes `boltFit` (drawing bolt vs hole) and `boltStress`.
- `fea-master-r50.mjs`: pushes those notes as gaps; message says "bolt force on one ear".
- `INPUT_BASIS.md`: corrected reading, drawing bolt, stress check.
- Tests: `cl-a1-fea-ear-bolt.test.mjs` rewritten; `cl-a1-fea-ear-fill.test.mjs` updated.

## Results
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs | PASS 6/6 |
| tests/cl-a1-fea-ear-fill.test.mjs | PASS |
| tests/cl-a1-fea-master.test.mjs (mirrors) | PASS |
| All 37 cl-a1 test files | 6 failures (r04c to r09), the same 6 as on main |
| Browser | NOT_RUN |

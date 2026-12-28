# Work report: PR 530, R7.2 CL-A1 bolt force per ear from the owner's clamp torque calculation

> Edited 28 Dec 2026: this report no longer quotes figures from the owner's clamp torque calculation. The page takes
> those values as typed inputs.

Assignment: the owner said "ok proceed" on 23 Dec 2026 to filling CL-A1's bolt force per ear from their clamp torque
calculation workbook.

## Source check (read from the owner's private copy, 23 Dec 2026)
- The sheet works the bolt force as pipe OD × clamp width × installation pressure for each pipe size. PR 538 corrected
  how that force is shared between the ears.

## Change
- `supports/cl-a1/fea-master-ear-bolt.mjs` (new): force per pipe size; `earBoltForce(nps, holeDiameter)`.
- `fea-master-r50.mjs`: under the ear strip choice, fills localFy with the force, localFx = 0, localM = 0, each with its source.
- `fea-master-ear.mjs`: gap notes for a size with no force and for the planar perforated-ear loads.
- `INPUT_BASIS.md`: reading, size map, hole mismatch, superseded .xls not used.

## Bolt size against drawing -0022 hole G
The calculation's own bolt did not pass the drawing's hole G at NPS 4 to 12 and was flagged in the fill. PR 538
replaced it with the drawing's bolt.

## Not filled, on purpose
The perforated-ear joint is planar in the ear plane; the clamp force acts through the ear thickness, so joint
loads and hole bearing stay blank as a gap.

## Results
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-bolt.test.mjs (new) | PASS 4/4 |
| tests/cl-a1-fea-ear-fill.test.mjs (updated; filled NPS 8 strip solves) | PASS 4/4 |
| tests/cl-a1-fea-master.test.mjs (mirror list) | PASS 6/6 |
| All cl-a1 tests | 6 failures (r04c to r09), the same 6 as on main |
| Browser | NOT_RUN |

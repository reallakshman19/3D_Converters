# Work report: CL-A1 gusset and shoe basis from shoe drawings CL-S1 and CL-S2 (R10.12)

## Assignment
Roadmap R10.12: record the gusset basis now that the owner has supplied shoe drawings CL-S1 and CL-S2 Rev 01
(26 Dec 2026, in the missing-sources package, which is not committed to this public repository).

## What the drawings show (our own words)
- Shoe stiffener plates are drawn as full-height rectangles with no taper (NPS 6 to 24 and 30 to 48), so the
  fill's tip depth = root depth now follows the drawings.
- Normal shoe height is 100 mm minimum, which matches the fill's 100 mm free web length.
- Member M by size, and 16 mm stiffeners for NPS 30 to 48, are recorded in INPUT_BASIS.md. They are not used by
  the fill yet.
- The NPS 6 to 24 shoe stiffener thickness is not given. The 10 mm dimension in CL-S1's 6 to 24 view is the
  secondary-member stiffener that note 6 leaves to the structural engineer. This is still open with the owner.

## Changes
- `fea-master-sourced.mjs`: `RECTANGULAR_WEB` now names the drawings instead of "Assumption", so tip depth no
  longer shows as a gap after "Fill from R50" on the web path. The value is unchanged (tip depth = web depth).
- `fea-master-r50.mjs`: the tip-depth gap label names the drawings.
- `INPUT_BASIS.md`: new section "Shoe and gusset shape"; the old assumption bullet is removed.
- docs/ mirrors of the two .mjs files are updated (INPUT_BASIS.md has no docs copy).

## Results that change
No calculated value changes. On the web path, the "Fill from R50" gap list drops tip depth and now shows only the
ear gap. Tests updated: cl-a1-fea-master, cl-a1-fea-ear-fill.

## Tests
- CL-A1 and fea-master tests: 89 pass. The 6 failures are the environment-only cl-a1-r04c..r09 files, which fail
  the same way on main. PASS for this change.
- The two updated tests pass, including "ships identically in both workspace copies".

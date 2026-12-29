# Work report: CL-A1 Design tab, drawing bolt and its source, FEA cap note, drawing torque check (roadmap R10.14)

> Edited 28 Dec 2026: this report no longer quotes figures from the owner's clamp torque calculation. The page takes
> those values as typed inputs.

## Assignment
Browser check 26 Dec 2026: at NPS 12 the CL-A1 Design tab showed a bolt stress above the historical screen while the
FEA tab showed the drawing M12 capped at that screen. Owner decision 26 Dec 2026 (answer "Drawing M12"):
the clamp drawing's bolt governs at NPS 12. Make the Design tab use the drawing bolt there, show the bolt's source on
the page, give the Design tab results before and after, check the drawing torque against its bolt, and warn on the
page (without changing a value) if that torque reaches a result.

## Finding: the Design tab already used the drawing M12
The browser-check report said the Design tab used an M16. That was wrong: the M16 on the page was the torque
calculation's own bolt, printed in the historical pressure trial's comparison line.
The Design tab's bolt is linked to the built-in drawing table (Rev 02 row 11): M12 x 45 in a 14 mm hole, tensile
stress area 84.27 mm². The two tabs differ in how they load that same bolt: the Design tab applies the installation
pressure target uncapped, on the tensile stress area; the FEA tab caps the bolt at the limit on its thread minor area
and works back the strip stress. Both reached the same conclusion (the M12 cannot carry the calculation's force within
its limit). No Design tab value changed.

## Changes
- New `converters/engineering-calculations/supports/cl-a1/design-bolt-rows.mjs` (named exports, under 80 lines):
  bolt in words with source (`M12 × 45 mm in a 14 mm hole, from clamp drawing STD-00-000000-MP-4337-00001-0022, Rev 02
  standard table row 11`, or `M16, entered by you` for a manual bolt); the historical screen in words; a note pointing to
  the FEA tab's capped result when the drawing bolt exceeds the screen; a drawing torque check.
- `empirical-view.mjs`: the per-split bolt tables use those rows, so "Split 1 historicalScreen [object Object]"
  (browser fault R10.13.5) is gone; the FEA note and the torque warning show under the bolt tables.
- `workspace.mjs`: passes the case state to the Design results view.
- `linked-inputs.mjs`: the comparison line now says the drawing bolt is used and the calculation's own bolt is for comparison only.
- `fea-master-ear-bolt.mjs`: the cap note no longer reads as if NPS 10 and 14 were another size (fault R10.13.8).
- docs mirrors updated. Backups #1726-#1729.

## Design tab, NPS 12, before and after
Force, torque and tensile stress were identical before and after. New rows: the bolt and its drawing source, the
historical screen in words, the FEA cross-reference and the drawing torque warning.

## Drawing torque check (drawing table torque, tensile stress area)
At the nut factor and screen then in use, the drawing's torque exceeded the screen from NPS 4 up and stayed within it at NPS 1/2 to 3.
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
Renamed for PR 568. Owner to raise the drawing torque with the drawing's owner.

# Work report: R7 CL-A1 ear fill from clamp drawing -0022

Assignment: the owner chose "Fill ear from drawing" on 22 Dec 2026. The All inputs fill modelled only the shoe web, so the ear strip and the perforated-ear joint were typed by hand.

## Change
- `supports/cl-a1/fea-master-ear.mjs` (new): ear table from clamp drawing STD-00-000000-MP-4337-00001-0022 Rev 02 (NPS 1/2 to 48; NPS 2 to 48 identical in Rev 01), columns B, A, C, D, G, transcribed on 19 Dec into the project's sourced-input sheet. `earGeometry(nps)` returns each value with its source row.
- `fea-master-r50.mjs`: `r50Master(design, { strip: 'ear' })` fills the ear root strip (length = C/2 - OD/2 - B, depth = B, width = A) and the perforated-ear joint (plate length = lever + D, width = A, thickness = B, hole radius = G/2 at the lever, centred). The default stays the shoe web, unchanged.
- `fea-master-view.mjs`: a "Strip and joint" choice (Shoe web / Ear) next to Fill from R50.
- `INPUT_BASIS.md`: the ear mapping and its source.
- The bolt force per ear is in no supplied file: strip loads, joint loads and hole bearing pressure stay blank and are listed as the gap.

## Results
| Check | Result |
| --- | --- |
| tests/cl-a1-fea-ear-fill.test.mjs (new) | PASS 4/4: NPS 8 values against drawing row 9, the force gap, both solvers run with an entered force, hole inside the plate for sample sizes, web fill unchanged |
| tests/cl-a1-fea-master.test.mjs | PASS 6/6 (mirror check now covers the new file) |
| All cl-a1 and fea-core tests (75) | Same 6 failures before and after |
| Browser | NOT_RUN (browser download refused by network settings) |

## Open
Gusset tip depth still needs drawings CL-S1/CL-S2. Bolt force per ear is still a typed value.

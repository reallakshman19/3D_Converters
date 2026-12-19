# CL-A1 sourced inputs + contact stiffness study — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Fill the CL-A1 "All inputs" values that R50 lacked with values from the owner's source files, each with its source, and study the contact penalty stiffness that stops most slip cases. |
| Branch | `feat/cl-a1-sourced-inputs` |
| Base commit | `main@e92871f` |
| PR status | DRAFT. Merge only on the owner's yes. |
| Owner decisions | 19 Dec 2026: "pipe sch consider as STD"; "ok proceed" to option 1 (sourced values + stiffness study, no default change). |
| Solver changes | None. No solver file and no solver default changed. The R50 trial `kn = 100` is unchanged. |
| Validation status | Node tests pass (see Evidence). Not run in a real browser (none in this runtime). |

## What changed

- New `cl-a1/fea-master-sourced.mjs` (pure data): STD wall per ASME B36.10M outside diameter, read from
  `STD-00-000000-CX-1206-00001-0014.xlsx` (torque A2) sheet `Pipe Sch`, column M, rows 12–47, each with its cell;
  NPS 42 and 48 are not in the sheet, so 9.525 mm (B36.10M STD) is used and labelled as an assumption.
  Shoe height E = 100 mm (`Clamped Shoe p1&2`!J14, Clamp.pdf p.6, torque PDF pp.7–8).
- `cl-a1/fea-master-r50.mjs` ("Fill from R50"):
  - pipe inner radius = Rₒ − STD wall (was the trial 10 % of Rₒ); trial wall only if the OD is not in the sheet.
  - web strip free length and joint plate length = 100 mm (shoe height).
  - gusset tip depth = web depth, labelled "Assumption: rectangular shoe web". No supplied file shows the gusset
    shape; drawing note 7 refers to CL-S1/CL-S2, not supplied. Assumed values stay listed under "check or enter".
- Docs mirror: both modules copied to `docs/` (byte-identical; test checks it).
- New `supports/cl-a1-studies/contact-stiffness-study.mjs` + `contact-stiffness-study.json` (study only).
- `supports/cl-a1-fea-core/parity-receipt*.json` regenerated, because the "Fill from R50" corpus now holds the
  sourced values and 24 more web/gusset cases.

## Source reading (owner's files)

| Input | Value | Source | Kind |
|---|---|---|---|
| Pipe wall | STD 2.77–9.525 mm by OD | torque A2 xlsx `Pipe Sch`!M12:M47 | direct; schedule chosen by owner |
| Pipe wall NPS 42, 48 | 9.525 mm | ASME B36.10M STD | assumption, not in owner files |
| Web strip / joint plate free length | 100 mm | `Clamped Shoe p1&2`!J14 / row 14; Clamp.pdf p.6 | direct (shoe height), applied as free length |
| Web depth | 250 / 300 / 400 mm (unchanged R50) | equals "MINI. SHOE LENGTH 200°" in drawing -0022 Rev 01 | confirms R50 |
| Gusset tip depth | = web depth | none | assumption (rectangular web) |
| Gusset plate width B | 0–271 mm | `Clamped Shoe p1&2` row 16 = shoe drg table B − 20 | not used: a width, no shape |

Notes: "Gusset Plate Thk." in the torque PDF summary is the row-16 value B, defined on p.6 as "Gussett plate width"
(formula `=VLOOKUP(...,4)-20`, drawing BA1200DX1051 table, 291 − 20 = 271). The torque calc's web (180–280 × 10/16 mm)
is an older shoe drawing and is not used; drawing -0022 Rev 01 backs R50's 250/300/400 mm.
Ear sizes are available from drawing -0022 (B, A, G direct; lever = C/2 − OD/2 − B derived) but are not wired here,
because "Fill from R50" fills the shoe web strip, not the ear strip.

## Evidence

- `node --test tests/cl-a1-fea-master.test.mjs`: 6/6 pass (fill test now asserts the STD wall cell, 100 mm lengths,
  the labelled tip-depth assumption, the NPS 42 assumed wall, and all seven checks ready for NPS 6 and 8).
- Quick parity corpus regenerated: 19 cases, IDENTICAL 15, PASS 2, NOT_CONVERGED 2.
- Full parity corpus regenerated: 261 cases, IDENTICAL 216, PASS 12, NEAR_ZERO 1, NOT_CONVERGED 31, FAIL 1.
  The FAIL is `r50-fill-nps-42-vector`, newly converging with the sourced wall: both codes converge and agree to
  1.09e-7 relative against the 1e-7 limit (axial drive at step 5), with inner Newton counts 11 vs 3 and 10 vs 7.
  CL-A1's solvers are unchanged; tolerance not loosened. Reported for the fea-core parity work, not fixed here.
- `node --test tests/cl-a1-fea-core-shadow.test.mjs`: 8/8 pass (quick corpus matches its receipt).
- Stiffness study, 52 "Fill from R50" slip cases, CL-A1's own solvers:

| kn (N/mm³) | 100 | 300 | 1000 | 3000 | 10000 | 30000 | 100000 |
|---|---|---|---|---|---|---|---|
| Converged | 23 | 28 | 32 | 34 | 37 | 35 | 36 |

  Key result (contact normal force; torque at peak twist) changes by a median of 0.12 % / 0.04 % / 1.5 %
  (normal / twist / shift-and-twist) from 3000 to 10000 and 0.08 % / 0.02 % / 0.16 % from 10000 to 30000; worst case
  1.3 %. At the trial kn = 100 the normal force is about 2 % lower than the converged value (e.g. NPS 8: 2319 N vs 2370 N).
  28 cases converge at every kn ≥ 10000; 3 never converge (NPS 12 and 18 shift-and-twist, NPS 48 twist).

## Not done / open

- Fill-time kn unchanged (100). Raising it to 10000 is a default change and waits for the owner.
- Remaining non-convergence at kn = 10000 (15 cases) is solver step control, not inputs; not coded.
- Gusset shape (CL-S1/CL-S2) and NPS 42/48 wall from owner files still missing. Installation closure (1 mm),
  split clearance (3 mm), penalty values and the twist history remain labelled R50 trial values.
- Not tried in a real browser.

## EXACT_NEXT_ACTION

Wait for the owner's decision on the fill-time kn (option: 10000 N/mm³) and on merging this draft.

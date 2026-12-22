# Work report: blast load calc (R3.4, fourth item of the PR 494 split)

## Recovery first
- Branch `feat/hazard-blast-r34`, stacked on PR 502 (stacked on 501, 499, 498, 497, 496). Merge order 496, 497, 498, 499, 501, 502, then this.
- Source: the blast part of PR 494 (`converters/hazard/blast/`, adapter, FPF1-HC-009 benchmark JSON). PR 494's blast workspace tabs, browser script and sample datasets were not carried over.
- Merge waits for the owner's explicit yes.

## Done
- Kernel rewritten around the FPF1-HC-009 Rev C method: P = (drag [+ overpressure]) x FDLF, Cw = Cd P / reference wind pressure, w = Cd P OD; overpressure only for OD 300 mm or more.
- Fixed (audit A494-02, A494-03):
  - No defaults: PR 494 used FDLF 1.25, Cd 1.0 and a 10 kN/m2 reference wind pressure when blank, and criticality 1. All are inputs now.
  - The drag basis is an input with three choices: ENTERED (explosion study), DNV_RP_D101_TABLE_3_1 (from the overpressure, table as copied in the FPF1-HC-009 workbook), ONE_THIRD_OF_CRITICALITY_1_DRAG (workbook convention, flagged with a warning). PR 494's silent overpressure / 3 fallback is gone.
  - PR 494's "recommended FDLF" from td/Tn (min 2, max 0.4, pi x ratio) had no source; removed.
  - PR 494's sample datasets (TNO curve 5 and a DNV stand-off sweep) had no checkable source; removed.
- Adapter `HAZARD.BLAST.SCREENING` registered, removed from pending; pipe size prefill for OD with its source.
- Validation suite, 14 cases: 9 FPF1-HC-009 rows (peak criticality 2 as one third, peak and average criticality 1 as entered, criticality 2 overpressure + drag with both OD branches), Table 3-1 interpolation and small-pipe hand cases, 3 refusals. Records under `ValidationRecords/EngineeringCalculations/HAZARD.BLAST.SCREENING/`.

## Provenance note
- The FPF1-HC-009 workbook is not in the repo or in Drive. Its values were transcribed in PR 494; every value was re-derived by hand on 22 Dec 2026. The workbook rows carry no pipe OD, so cases pick 168.3 mm or 323.9 mm to select the branch each column uses.
- DNV-RP-D101 drag coefficients for other shapes stay a data gap (D-11): Cd is an input.

## Checks
- PASS: `tests/hazard-blast-load.test.mjs` 7/7 (no defaults and four factor falsifiers, drag basis required and no overpressure / 3 fallback, Table 3-1 ends and no extrapolation, OD branch and line load, prefill source, module size and mirrors).
- PASS: blast suite 14/14; validation reports and core tests at their base-branch state.
- PASS: engineering/vibration/hazard/app subset 1702 tests, 88 failures: the 87 on main plus `hp-piping-class-engineering-review-disposition-ui` test 1, which also fails on main when run alone.
- NOT_RUN: real-browser check (no Chromium here).

# Work report: surge and momentum calc (R3.1, first item of the PR 494 split)

## Recovery first
- Branch `feat/vib-surge-t28`, stacked on PR 498 (which is stacked on 497 and 496). Merge order 496, 497, 498, then this.
- Source: the surge part of PR 494 (`feat/vib-slug-tha`): transient modules, adapter. PR 494's surge workspace tabs and its KS-PR-CAL-0090 fixture were not carried over (see below).
- Merge waits for the owner's explicit yes.

## Done
- `converters/vibration/transients/` (calculate-t28, limit-force, liquid-closure, liquid-opening, index) from PR 494.
- Fixed: liquid closure wave speed. EI T2-7 prints Dext/(1000 T Eml) with T in metres; reading T in mm into that form shrank the wall term 1000-fold and gave the rigid-pipe speed (1480 m/s for D.4.2 instead of EI's 1293 m/s). Now c = 1/sqrt(rho (1/K + Dext/(T Eml))) with both in mm.
- Fixed: a blank closure valve type silently became Globe. Now refused unless the user enters UNKNOWN or opts in to the EI rule.
- Adapter `VIB.SURGE.MOMENTUM`: no input defaults (audit A494-03), real quantities and units (mass flow, density, velocity, temperature, time), registered and removed from pending.
- Validation suite, 8 cases: EI D.2.5 (two lines) and D.4.2 (the values EI computes correctly) as published; Veridian lines 7, 8, 12 at full precision; two hand cases (liquid opening, gas closure). Fixture `tests/fixtures/surge-t28-benchmark-cases.json`.
- Records under `ValidationRecords/EngineeringCalculations/VIB.SURGE.MOMENTUM/`, schematic, step breakdown, pipe-size prefill (fills Dext, T and the Sch 40 wall of that size, each with its source).
- Vibration benchmark registry: surge (`valveTransients`) gets B1 (EI) and B2 (Veridian and hand) families; tests that pinned surge as blocked updated to the new state.

## Not carried over from PR 494
- EI D.4.2 prints Psurge 54084 Pa, closure Fmax 2.75 kN and LOF 0.70. That Psurge equals P1 x sqrt(|Omega|), not the T2-7 expression (4500 Pa, 0.23 kN, LOF 0.06, as Veridian). Those three values are excluded from the comparison and noted in the record scope. PR 494's reconciliation receipt blamed the wave speed for this, which is not the cause.
- KS-PR-CAL-0090 expected values in PR 494 match the code to 16 digits and could not be read back from the workbook here, so they are not used as an oracle.
- PR 494's separate surge workspace UI: the engineering console form, validation report and records cover the calc.

## Checks
- PASS: `tests/vibration-surge-t28.test.mjs` 6/6 (wave speed falsifier, blank valve falsifier, no defaults, prefill sources, module size and mirrors).
- PASS: surge validation suite 8/8; all suites and records tests pass.
- PASS: engineering/vibration/hazard/app subset 1555 tests, 87 failures identical to main, 0 new.
- NOT_RUN: real-browser check.

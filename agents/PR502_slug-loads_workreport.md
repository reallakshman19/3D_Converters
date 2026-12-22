# Work report: slug loads calc (R3.3, third item of the PR 494 split)

## Recovery first
- Branch `feat/vib-slug-r33`, stacked on PR 501 (stacked on 499, 498, 497, 496). Merge order 496, 497, 498, 499, 501, then this.
- Source: the slug part of PR 494 (`converters/vibration/slug/`, adapter, benchmark JSON). PR 494's separate slug workspace tabs and browser script were not carried over: the engineering console form, schematic and records cover the calc.
- Merge waits for the owner's explicit yes.

## Done
- Kernel moved over: travelling slug (trapezoid force pulse per bend, continuity for velocity and slug length), single elbow, SDOF dynamic load factor (exact piecewise-linear response).
- Fixed (audit A494-02 and hygiene):
  - No defaults: PR 494 pre-filled velocity 86.9 m/s, density 33.3 kg/m3, fn 14 Hz, DLF 2.0, damping 0.02 and guessed the method from the inputs. All removed; blank stays blank and is refused.
  - PR 494 marked any force of 5 kN or more as REVIEW. That limit had no source; removed. The calc produces loads for a time-history model and reports no pass or fail.
  - A second or later bend with no tangent-to-tangent length was silently given 0 mm; now refused. Overlapping bends refused.
  - The DLF used only the first bend; now the governing bend over all bends, with its number.
  - Arbitrary node label default '120' removed.
- Adapter `VIB.SLUG.TIME_HISTORY` with real quantities (velocity, density, frequency, force, time); registered, removed from pending. Bend table has JSON guidance with an example.
- Base pipe size prefill (OD, wall, bore) with its source.
- Validation suite, 11 cases: Slugflow Rev A long and short slug (7 bends each, 37 checks per case) and the ITHACA elbow, as reference-code parity; three closed-form ramped-step DLF cases (Biggs 1964), a 180 deg return bend, four refusals. Records under `ValidationRecords/EngineeringCalculations/VIB.SLUG.TIME_HISTORY/`.
- Vibration benchmark registry: `slugFlow` gets B1 (owner workbooks) and B2 (closed form) families. Slug stays out of the EI main-line LOF aggregation (specialist route).

## Provenance note
- The two workbooks are not in the repo or in Drive. Their values were transcribed in PR 494; every value was re-derived by hand on 22 Dec 2026 and agrees within display rounding (whole ms and N; ITHACA uses pi = 3.142 and 2 decimals).

## Checks
- PASS: `tests/vibration-slug-loads.test.mjs` 9/9 (no defaults, DLF and damping falsifiers, no method guess, no invented limit, tangent-to-tangent refusal, momentum and timing, closed-form DLF incl. damped step, prefill sources, module size and mirrors).
- PASS: slug suite 11/11; validation reports, registry, console preflight, core tests at their base-branch state.
- PASS: engineering/vibration/hazard/app subset 1694 tests, 88 failures: the 87 on main plus `hp-piping-class-engineering-review-disposition-ui` test 1, which also fails on main when run alone.
- NOT_RUN: real-browser check (no Chromium here).

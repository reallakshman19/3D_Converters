# Work report: deadleg pulsation calc (R6.3, EI AVIFF T2.6)

## Recovery first
- PR 516, branch `feat/vib-deadleg-t26-r63`, base `feat/vib-mech-excitation-r62` (PR 515, R6.2; contains main 7886f18). Merge order: 511, 515, then this.
- Merge waits for the owner's explicit yes.
- Exact next action: owner review. Nothing is stacked on this branch. R6.1 (thermowells) waits for ASME PTC 19.3 TW from the owner (D-16).

## Done
- Kernel `converters/vibration/deadleg/calculate-t26.js`. The critical diameter and Strouhal equations stay in the existing `deadleg/method.js`, which now exports them, so there is one copy of the EI constants. They were checked against the page image of Flowchart T2-4 (printed p. 58, PDF p. 66).
- One closed sidebranch per run. EI gives each sidebranch its own LOF and takes the highest for the line.
- No defaults. Sound speed is typed or worked out from EI B.8.1 with the five molecular weights printed in EI B.4.
- Below the critical diameter the length, viscosity and sound speed are not asked for. Above it, a blank one is refused.
- Refused: liquid and multiphase, sidebranches that divide (EI T2.6.3), velocity above the sound speed.
- Adapter, suite (21 cases), records, schematic, step breakdown, benchmark families in `benchmark-families-t2-coverage.js`.

## Decisions on points the flowchart leaves open
- EI doubles S when `dint / Dint = 1`. The app does this for equal bores only, with no tolerance of its own. If the ratio would print as 1.0 (0.95 to 1.05) without being 1, and doubling would change the LOF, the app says so and leaves the result as printed.
- The doubling is printed only on the path for Re up to 1.6e7. Equal bores above that are not doubled, and are flagged in the same way.
- A sidebranch 1.05 times the main bore or more gives a warning, not a refusal. EI prints no limit.

## Effect on the EI line total
- The benchmark gate opens for deadleg pulsation. Checked on both trees with FIT 0.34 and a deadleg assessment of 1.0: before, no total (`BENCHMARK_NOT_READY`); now 1.0.
- No page creates a deadleg assessment for a line yet, so a real line that needs one still has no total (`MISSING_ASSESSMENT_SET`). Feeding the result into the line total is not part of this PR.

## Validation basis
- PUBLISHED: EI D.2.2, printed pp. 180 to 183. Every printed step for three sidebranches, plus the critical diameter of the 14 in cooler supply. EI's printed results follow from the whole-millimetre bores in its table and from Te = °C + 273, so the cases use those.
- ORACLE: Veridian .eit lines 4 and 8, LOF only. Separate software but the same EI example plant, so weaker evidence than a second plant would be.
- HAND: 8 cases for the paths the example does not reach, worked with 30-digit arithmetic outside the app.
- 7 refusals.

## Veridian line 7 disagrees with EI
- Veridian stores LOF 1.00 for the 2 in PSV bypass upstream. EI prints Fv/Fs 0.94 and LOF 0.29 for it. The inputs stored in the Veridian file also give 0.94 by T2.6.
- The file does not show how 1.00 was reached. It stores a throat edge radius (9.7 mm), which T2.6 does not use.
- The app follows EI. The case is in the fixture under `veridianDisagreement`, has its own test, and is not a benchmark.

## Left out, and data gaps
- Sidebranches that divide, and the detailed acoustic analysis EI recommends at LOF 1.0.
- A scan over the operating range. EI T2.6.1 asks for it; each run here is one operating point.
- No published example with Re above 1.6e7.
- `EI_GAS_THERMODYNAMIC_ROWS` in `masters/ei-aviff-appendix-b-data.js` holds specific heat ratios, sound speeds and extra gases that the EI page does not print. This calc does not read it. Reported, not changed.
- Prefill is R4.3 (other session): pipe bores, density and viscosity are typed here.

## Coordination
- PR 509 also edits `analysis-formatter.js` and `tabs/engineering-schematics/index.js`. Whichever lands second needs a small merge there.

## Checks
- PASS: `tests/vibration-deadleg-t26-calc.test.mjs` 12/12.
- PASS: suite 21/21 (88 checks); records rebuild identically.
- PASS: 59 touched test files compared with PR 515: 0 new failures (12 fail on both).
- PASS: Chromium run: blank form refused; EI sidebranch 2 gives 0.94 and 0.29; mixed units (in, mm, ft, kg/h, cP) give LOF 1.0; validation view 21/21. Screenshot `agents/evidence/PR516-r63/deadleg.png`.
- PASS: eng-calc-test-set on PR 516 at 179c28e, after main was merged in. Only the backup log conflicted; entries of both sides are kept.
- FAIL, not caused here: 26 other jobs are red at 179c28e. 25 of them show the same errors in the job logs of PR 511 and of PR 513, the last PR merged to main. The other one, `node-and-chromium`, runs the whole repository suite and fails the same 187 tests as on PRs 502 and 511. Causes are listed in the CI comment on the PR.
- NOT_RUN: the full local test set (CI does this).

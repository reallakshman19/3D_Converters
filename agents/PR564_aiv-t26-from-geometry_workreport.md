# AIV: work out A, S, B and FLM1 from each discontinuity (EI Flowchart T2-6)

## Assignment
Owner, 25 Dec 2026: "Fix it" (fix the AIV page so its LOF is worked out from each line's own data, checked against the EI example, with a warning when a value is missing).

## What was wrong
`calculateDiscontinuity` in converters/vibration/aiv/aiv-calculator.js took A, S and B from the assumption profile's D.2.3 worked-example values (0.93989, 68.229, 152.207) and FLM1 from its printed 1.2133 (or 1.2110 in RECALCULATED mode) for every line, and applied FLM2 to every discontinuity. So the assessment LOF was 0.29 for every line at any sound power. Before this change, raising the sound power at the weld even lowered Lf, because FLM2 rises with sound power while B stayed fixed.

## Source
EI AVIFF Guidelines 2nd edition, from the owner's copy in reallakshman19/Common (commit 1b31aeb), Flowchart T2-6, page 61:
- s = 91.9 - Dext/T
- a = 3.28e-7 (Dext/T)^3 - 8.503e-5 (Dext/T)^2 + 7.063e-3 (Dext/T) + 0.816
- B = a (PWL - 0.112762 s - 0.001812 s^2 + 4.307277e-5 s^3)
- FLM1 = -0.07 + 0.91 r + 1.32/r - 0.48 r^1.5 + 0.065 r^2 if r = Dext/dext < 10, else 0.5
- FLM2 = 0.29 + 0.09 tanh[(PWL - 172)/2.9] for a weldolet type fitting only
- FLM3 = 0.263 + 0.087 tanh[(PWL - 172)/2.9] for duplex piping only
- Lf = -0.1303 ln(N) + 3.1, taken as 0 if <= 0 and 1 if >= 1; LOF = Lf if Lf >= 0.5, else 0.29
- log10 N: unchanged, the official errata feed equation (c0 = 470711.5155) the app already used; the guideline page prints 470712.5155, and the errata value is the one that reproduces D.2.3's log10 N of 9.9026.
The existing `finalLof` cap at 1 agrees with the flowchart.

## Change
- New converters/vibration/aiv/aiv-t26-discontinuity.js: the T2-6 stage from the discontinuity's main OD, main wall thickness, branch OD, assessment type, duplex state and point sound power, each relation with its source.
- A missing main OD, main wall thickness or branch OD stops the calculation with the value named; no example value is used in its place.
- Values entered by the user (`t26EnteredValues`: A, S, B, FLM1, with a required source) replace the calculated ones and are named in a warning.
- Duplex state UNRESOLVED: FLM3 not applied, with a warning that the LOF is higher if the piping is duplex.
- The AIV page passes these warnings into the result, naming the assessment.
- The profile's D.2.3 values stay as the worked-example reference only (FLM1 variance display, benchmark gates); the profile editor heading says so. The historical 22-check record panel says the live calc no longer uses them.
- The calculation steps view shows A / S / B.

## Published case (EI D.2.3)
- Printed-chain checks 06 to 18: the panel now enters D.2.3's printed A, S, B and FLM1 on the weldolet, with their source, so the N, FLM and Lf arithmetic is still checked against EI's printed numbers at the old tolerances. All pass.
- New geometry checks 26 to 31, nothing entered: A 0.9398945 (printed 0.93989, within half the last digit), S 68.22911 (68.229), B 152.193 (152.207, within a x 0.05 dB because EI prints the point sound power to 0.1 dB), FLM1 1.21098 (printed 1.2133, within the existing documented 0.0024 variance), Lf 0.312 (0.31), LOF 0.29. All pass.
- The D.2.3 intermediates log10 N, N and N after each factor only matched exactly before because A, S, B and FLM1 were copied from the example. From geometry they come out at log10 N 9.9067 (printed 9.9026), N 8.07e9 (7.99e9) and N after FLM2 1.96e9 (1.95e9). The cause is that EI rounds the point sound power to 164.4 dB, while the app carries 164.373 dB. The LOF is unchanged at 0.29.
- Panel: 4 cases, 25 checks, all pass; receipt 31 of 31. Records rebuilt (`node scripts/build-validation-records.mjs --only VIB.AIV.ACOUSTIC --revision c93b2123`), adding D23_WELDOLET_01_GEOMETRY.

## Before and after (D.2.3 network, relief flow and line geometry varied)
| Line | Point PWL dB | LOF before | LOF after |
|---|---|---|---|
| D.2.3 weldolet, 6 in Sch 40, 2 in branch | 164.37 | 0.29 | 0.29 |
| Same weldolet, relief flow x3 | 173.92 | 0.29 | 0.898 |
| Same weldolet, relief flow x6 | 179.94 | 0.29 | 1.00 |
| 6 in Sch 80 main, 2 in weldolet, flow x3 | 173.90 | 0.29 | 0.661 |
| 12 in Sch 40 main, 2 in weldolet, flow x3 | 174.07 | 0.29 | 1.00 |
| 6 in Sch 40 main, welded tee 2 in, flow x3 | 173.92 | 0.29 | 0.758 |
| 24 in Sch 10 main, 2 in weldolet (Dext/dext over 10), flow x6 | 180.17 | 0.29 | 1.00 |

## What the EI source does not settle
- FLM1 for a welded support or another discontinuity with no branch: the flowchart only gives Dext/dext. The calc still needs a branch OD for every assessment, as before.
- Duplex state UNRESOLVED: not covered; FLM3 is not applied and a warning says so.
- Wall thickness T: the flowchart says "wall thickness of the main line" without saying nominal or corroded; the calc uses the entered main wall thickness as given.
- The assumption profile still fills missing assessment cells (main OD 168.3, wall 7.11, branch 60.3 mm, from D.2.3) after the user accepts them on the page, marked [A]. That is visible but still the example's pipe; not changed here.

## Results
- tests/aiv-t26-from-geometry.test.mjs: 9 PASS (A and S against D.2.3, LOF responds to sound power and to wall thickness, FLM1 below and at 10, FLM2 weldolet only, FLM3 duplex only, Lf limits, missing values named, entered values warned and sourced, page warning names the assessment).
- AIV tests: all pass. Engineering, vibration and CI list tests: 2495 PASS, 0 FAIL, 3 skipped.
- Test expectations changed, each because A, S, B and FLM1 now come from geometry: vibration-aiv-auto-product-path (geometry chain values; the printed chain kept as a separate test with entered values), r10-6-aiv-validation-panel and engineering-validation-records (4 cases, 25 and 31 checks). No tolerance was loosened on an existing check.
- Import check: 0 missing, 0 mirror diffs.
- Browser: NOT_RUN.

# Work report: three calculation corrections from the calc sign-off packs (PR 582)

Changes calculated results. Calculation statuses stay as they are.

## Assignment
Owner, 27 Dec 2026: "Yes, do both" (merge PR 581, and draft a second PR for the three corrections PR 581 left to the owner).
The branch weld trim stays out: it changes the result by under 1 %. Base: main 8cd8776c (PR 581 merged).

## What changes
1. **UG-28 Factor A** (`pipe/external-pressure-factor-a.js`, new). Below the long-cylinder line A is now the lower of the
   Windenburg–Trilling equation and the von Mises lowest-lobe buckling strain, bridged between lobes. The long-cylinder value
   1.1(t/Do)², the 0.1 cap and Do/t < 4 are unchanged. PR 581's 15 % warning is removed.
2. **B31.3 304.1.3 stress limit for Do/t < 10** (`pipe/external-pressure-ug28.js`). New optional input "Stress limit rule for
   Do/t < 10": VIII-1 (2 ×) or B31.3 (1.5 ×), each with 0.9 × yield. Blank keeps the VIII-1 result and now says so on the page.
   With B31.3 chosen the page asks for the full Table A-1 stress, so the 0.75 workaround is not applied twice. The 1.5 × was
   read on a public page and is marked for the engineer to confirm in the Code.
3. **Flange leakage bolting gate** (`flange/nc3658-3.js`): 20,000 psi converted exactly instead of 138 MPa. No result changes;
   bolting at exactly 20,000 psi (137.895 MPa) is now accepted.

## How good the new Factor A is
| Compared with | Before | Now |
|---|---|---|
| 140 Table G points from the owner (Do/t 150 to 1000) | −4.1 % to +57.8 %, high at 130 | −5.1 % to +0.3 %, median −0.1 % |
| 15 public reference values already in the suite | −8.9 % to +3.5 % | −10.0 % to −0.1 % (the band stays ±10 %) |

Below Do/t 150 the support is weak: six public values (Do/t 20, 32, 48, 60, 80, 124), all 0 to 10 % above the formula. The von
Mises value alone would raise A there by up to about 12 % (Do/t 10), and by up to about 6 % above Do/t 150, so the lower of the
two formulas is used everywhere. No result rises at any of 24,276 grid points (Do/t 4 to 1000, L/Do 0.05 to 50).

Largest fall in allowable pressure Pa by range, elastic Factor B (Pa follows A):

| Do/t | L/Do 0.05 to 0.1 | 0.1 to 0.3 | 0.3 to 1 | 1 to 5 | 5 to 15 | 15 to 50 |
|---|---|---|---|---|---|---|
| 10 to 20 | 0 | −4 % | −4 % | −12 % | 0 | 0 |
| 20 to 40 | 0 | −16 % | −3 % | −13 % | −13 % | 0 |
| 40 to 80 | −35 % | −21 % | −3 % | −13 % | −13 % | 0 |
| 80 to 150 | −51 % | −10 % | −2 % | −11 % | −13 % | 0 |
| 150 to 300 | −37 % | −4 % | −2 % | −10 % | −13 % | −12 % |
| 300 to 1000 | −11 % | −1 % | −2 % | −9 % | −13 % | −13 % |

With Factor B estimated for A333 Gr 6 at 180 °C the falls are smaller where the wall yields: at most 4 % below Do/t 40, at most
2.4 % for L/Do below 1, and up to 13 % for Do/t 40 and above at longer lengths.
Example, Do/t 150, L/Do 10, E 200 GPa, 0.060 MPa: Pa 0.0631 (pass) becomes 0.0550 (fail).

## Changed benchmark cases (18, all still PASS, no expected value changed)
| Case | Factor A | Change | Pa, MPa |
|---|---|---|---|
| UG28_LIGO_B5_corroded | 0.0001831 → 0.0001736 | −5.2 % | 0.1022 (unchanged, A entered) |
| UG28_LIGO_B5_MAEP | 0.000418 → 0.0003947 | −5.6 % | 0.3552 (unchanged, A entered) |
| UG28_LIGO_B6_corroded | 0.000264 → 0.0002603 | −1.4 % | 0.1021 (unchanged, A entered) |
| UG28_LIGO_B6_MAEP | 0.0005562 → 0.0005484 | −1.4 % | 0.2392 (unchanged, A entered) |
| UG28_SLIDES_EX2_SA515_70 | 0.004295 → 0.004051 | −5.7 % | 3.735 (unchanged, A entered) |
| UG28_SLIDES_EX3_QUIZ | 0.002226 → 0.002108 | −5.3 % | 2.868 (unchanged, A entered) |
| UG28_FACTOR_A_LIGO_B5_corroded | 0.0001831 → 0.0001736 | −5.2 % | 0.1139 → 0.108 |
| UG28_FACTOR_A_LIGO_B5_MAEP | 0.000418 → 0.0003947 | −5.6 % | 0.4495 → 0.4244 |
| UG28_FACTOR_A_LIGO_B6_corroded | 0.0002641 → 0.0002603 | −1.4 % | 0.1105 → 0.1089 |
| UG28_FACTOR_A_LIGO_B6_MAEP | 0.0005562 → 0.0005484 | −1.4 % | 0.3803 → 0.375 |
| UG28_FACTOR_A_PVENG_p5 | 0.0001698 → 0.0001604 | −5.6 % | 0.1061 → 0.1002 |
| UG28_FACTOR_A_PVENG_p10 | 0.0002232 → 0.0002177 | −2.5 % | 0.1048 → 0.1022 |
| UG28_FACTOR_A_PVENG_p15 | 0.0005323 → 0.00053 | −0.4 % | 0.2381 → 0.237 |
| UG28_FACTOR_A_PVENG_p23 | 0.002174 → 0.002147 | −1.2 % | 0.576 → 0.5689 |
| UG28_FACTOR_A_PVENG_p33 | 0.0002862 → 0.0002839 | −0.8 % | 0.106 → 0.1051 |
| UG28_FACTOR_A_PVENG_p38 | 0.0002523 → 0.0002481 | −1.7 % | 0.1079 → 0.1061 |
| UG28_FACTOR_A_SLIDES_EX2 | 0.004295 → 0.004051 | −5.7 % | 17.9 → 16.88 |
| UG28_FACTOR_A_SLIDES_EX3 | 0.002232 → 0.002114 | −5.3 % | 6.19 → 5.863 |

In the first six cases A is entered, so only the cross-check value moves. No other calculation's result changes.
The B31.3 rule example (Do/t 3, S 152, Sy 359, B 179.5 MPa): Pa 114.7 MPa with VIII-1, 101.3 MPa with B31.3.

## Validation
| Check | Result |
|---|---|
| Registry tests for the two calcs | PASS |
| All calc validation suites, before and after | PASS: 146 of 146 external pressure checks; only the 18 cases above move |
| Validation records rebuilt for the two calcs only | PASS |
| 196 test files that touch the engineering calcs, against main | PASS: the same failures as main |
| Pages opened in a browser | NOT_RUN |

Error ranges only are given here; no Table G or CS-2 value is stored (owner decision R10.11).

## Exact next action
Owner review. Do not merge without the owner's explicit yes on this PR.

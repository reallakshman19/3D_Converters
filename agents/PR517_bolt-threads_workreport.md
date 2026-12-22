# Work report: R9.6 bolt thread table and R4.3 bolt pickers

Assignment: roadmap R9.6 with R4.3, PR 517 (draft). Base: PR 514 (R9.2, `claude/exciting-brown-8mtc3k`).
Criticality: ENGINEERING_CRITICAL (thread geometry feeds preload, torque and bolt stress inputs). No calc kernel, unit rule or tolerance is changed.
Status: thread half done. The bolt grade strength half waits for the owner's source decision (below).

## What changes
- `catalog/bolt-thread-data.js`: sizes and pitches only. UNC 1/4 to 4 in (24 sizes), 8UN 1 to 6 in (33 sizes), ISO metric coarse M6 to M68 (23 sizes).
- `catalog/bolt-threads.js`: pitch diameter, lead, stress area and stress-section diameter computed from size and pitch.
- `catalog/bolt-prefill.js`, `tabs/engineering-console-bolt-control.js`: the picker, registered in `selector-hub.js`.

| Page | A pick fills |
| --- | --- |
| Bolt preload and short-form torque | tensile stress area, nominal diameter |
| Bolt detailed friction torque | nominal diameter, pitch diameter, lead, 30° half-angle |
| Bolt installation strength | tensile stress area, stress-section diameter |

Preload, preload fraction, friction coefficients, nut factors, bearing friction radius, thread torque and reference stress stay typed. No named source for friction or nut factors was found.

## Sources (public)
| Item | Source |
| --- | --- |
| UNC and 8UN pitch (ASME B1.1 series) | NBS Handbook H28 (1969) Part I, tables 2.8 and 2.13, nvlpubs.nist.gov |
| ISO metric coarse pitch (ISO 261 series) | NBS Handbook H28 (1957) Part III, table 14.1. It prints no coarse pitch above M68, so the picker stops there |
| Pitch diameter D - 0.64952 P, lead = pitch, 60° thread | H28 (1969) Part I table 2.1 and par. 3.4; H28 (1957) Part III figure 14.3 for metric |
| Inch stress area pi/4 (D - 0.9743/n)^2 | H28 (1969) Part I appendix A5, for steel up to 180,000 psi |
| Metric stress area pi/4 (D - 0.9382 P)^2 | Sandia SAND2008-0371 eq. 37, after Bickford |

The stress-section diameter is the diameter of the circle whose area is the tensile stress area. That is this work's reading of the field; the engineer can type over it.

## Validation
| Check | Status | Basis |
| --- | --- | --- |
| 57 inch sizes: pitch diameter, stress area, lead angle against H28's printed values | PASS to half the last printed digit, one exception below | Independent, published |
| Metric M12 and M36 stress area and pitch diameter | PASS | HAND: no free source prints a metric stress area table |
| 3/4-10 UNC short-form torque from a pick, 219.19 lbf ft | PASS | HAND, from H28's printed area |
| tests/engineering-bolt-prefill.test.mjs (new) | PASS 9/9 | |
| Prefill contract, console, B31.3, fluid, piping class and bolt suites | PASS, except 10 console, core and FIT tests that also fail on main 7886f18 (main merged in) | |
| Browser, three pages with a pick applied | PASS: pick, source line, result, no page errors | Headless Chromium, screenshots below |
| Validation suites and records for the three bolt calcs | NOT_RUN: none exist (PR 509 reports the same) | |
| eng-calc-test-set workflow | See the PR checks | |

Exception: H28 prints 1.78 in2 for 8UN 1-5/8 in both the 1957 and 1969 editions. Its own formula gives 1.7747, so the table looks rounded twice. The picker fills the formula value (0.3 % lower). The test names this one row; every other row keeps the half-digit limit.

## Open: bolt grade strength
Minimum yield by size band for A193 and A320 grades is printed only in the paid ASTM standards and in supplier copies. Public government reports found so far give A193 B7 as 105 ksi yield, 125 ksi tensile (OSTI 86969, OSTI 6587923), without the size bands. Supplier copies differ on A193 B8M class 2 up to 3/4 in: 95 or 96 ksi. Nothing is embedded; the owner has been asked.

## Data gaps
- Does not touch D-04 or D-08; both stay as PR 514 leaves them.
- Bolt grade strength: open, see above. Friction and nut factors: no named source, stay typed.

## Findings, not changed here
- The drawing, step breakdown and result line for these pages are in PR 509 (R9.5, another agent), not on this branch.
- Input boxes sit at different heights when only some fields in a row show a source line. Shared layout, all pages.

## Screenshots
Short form, 3/4-10 UNC:
![Short form](screenshots/R9.6/bolt-short-form.png)
Detailed friction, M36 x 4:
![Detailed friction](screenshots/R9.6/bolt-detailed-friction.png)
Installation strength, 1-1/2 in 8UN:
![Installation strength](screenshots/R9.6/bolt-installation-strength.png)

## Handover
EXACT_NEXT_ACTION: owner picks the bolt grade source. Then add the grade picker to this PR.

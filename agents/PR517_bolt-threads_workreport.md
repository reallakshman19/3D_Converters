# Work report: R9.6 bolt thread and grade tables and R4.3 bolt pickers

Assignment: roadmap R9.6 with R4.3, PR 517 (draft). Base: main; main 32b085d is merged in.
Criticality: ENGINEERING_CRITICAL (thread geometry and yield feed preload, torque and bolt stress inputs). No calc kernel, unit rule or tolerance is changed.
Status: threads and grades done. Waits for the owner's review and merge decision.

## What changes
- `catalog/bolt-thread-data.js`: sizes and pitches only. UNC 1/4 to 4 in (24 sizes), 8UN 1 to 6 in (33 sizes), ISO metric coarse M6 to M68 (23 sizes).
- `catalog/bolt-threads.js`: pitch diameter, lead, stress area and stress-section diameter computed from size and pitch.
- `catalog/bolt-grade-data.js`: minimum yield of 14 ASTM grades and 3 ISO classes by diameter band, each band with its source.
- `catalog/bolt-prefill.js`, `tabs/engineering-console-bolt-control.js`: the picker, registered in `selector-hub.js`.

| Page | A pick fills |
| --- | --- |
| Bolt preload and short-form torque | tensile stress area, nominal diameter; with a grade, the reference stress |
| Bolt detailed friction torque | nominal diameter, pitch diameter, lead, 30° half-angle |
| Bolt installation strength | tensile stress area, stress-section diameter; with a grade, the reference stress |

The grade is optional. It fills the reference stress with the minimum yield at room temperature for the picked size. Without a grade the reference stress stays typed. Preload, preload fraction, friction coefficients, nut factors, bearing friction radius and thread torque stay typed. No named source for friction or nut factors was found.

## Sources (public)
| Item | Source |
| --- | --- |
| UNC and 8UN pitch (ASME B1.1 series) | NBS Handbook H28 (1969) Part I, tables 2.8 and 2.13, nvlpubs.nist.gov |
| ISO metric coarse pitch (ISO 261 series) | NBS Handbook H28 (1957) Part III, table 14.1. It prints no coarse pitch above M68, so the picker stops there |
| Pitch diameter D - 0.64952 P, lead = pitch, 60° thread | H28 (1969) Part I table 2.1 and par. 3.4; H28 (1957) Part III figure 14.3 for metric |
| Inch stress area pi/4 (D - 0.9743/n)^2 | H28 (1969) Part I appendix A5, for steel up to 180,000 psi |
| Metric stress area pi/4 (D - 0.9382 P)^2 | Sandia SAND2008-0371 eq. 37, after Bickford |

The stress-section diameter is the diameter of the circle whose area is the tensile stress area. VDI 2230 Part 1 (2003) section 5.5.1 uses this d_S for tightening torsion of standard bolts, from the owner's source search. Shigley eq. 8-7 uses the root diameter, but for power screws. The root diameter gives a higher twist stress, so an engineer who wants it can type it.

## Validation
| Check | Status | Basis |
| --- | --- | --- |
| 57 inch sizes: pitch diameter, stress area, lead angle against H28's printed values | PASS to half the last printed digit, one exception below | Independent, published |
| Metric M12 and M36 stress area and pitch diameter | PASS | HAND: no free source prints a metric stress area table |
| 3/4-10 UNC short-form torque from a pick, 219.19 lbf ft | PASS | HAND, from H28's printed area |
| Inch against metric yield of the same grade, 21 bands from separate tables | PASS within 5 MPa | Two printed tables; the metric ones are rounded |
| Yield at the band edges, 42 grade and size pairs | PASS | Typed separately from the owner's file |
| Yield against the ASTM and ISO originals | NOT_RUN by this work: not available here | |
| tests/engineering-bolt-prefill.test.mjs (new) | PASS 14/14 | |
| Prefill contract, console, B31.3, fluid, piping class and bolt suites | PASS, except 10 nearby tests that also fail on main 32b085d | |
| Browser, three pages with a pick applied | PASS: pick, source line, result, no page errors | Headless Chromium, screenshots below |
| Validation suites and records for the three bolt calcs | NOT_RUN: none exist | |
| eng-calc-test-set workflow | See the PR checks | |

Exception: H28 prints 1.78 in2 for 8UN 1-5/8 in both the 1957 and 1969 editions. Its own formula gives 1.7747, so the table looks rounded twice. The picker fills the formula value (0.3 % lower). The test names this one row; every other row keeps the half-digit limit.

## Bolt grade sources
The owner had the tables searched and supplied the result on 2026-12-22. This work did not see the standards itself: the ASTM text is paid and the supplier sites are not reachable from this session. The page shows each value's own source.

| Read in | Rows used |
| --- | --- |
| The standard: ASTM A193/A193M-22 and -08b, A320/A320M-10, ISO 898-1:2013 | B7 (except inch over 4 to 7), B16 over 4 to 8 in, B8 class 2 to 3/4 in and M20, B8M class 2 to 1 in; A320 L7, L7M, B8 and B8M class 1, B8M class 2 to 3/4 in and 20 mm; 8.8, 10.9, 12.9 |
| Supplier reprint, named on the page | All other rows, including all of B7M and L43, and most of B8 and B8M class 2 above 3/4 in |

Rows left out:
- A193 B8M class 2 at 100 ksi (fsrak.com) and 50 ksi (boltport.com) for small sizes. The standard prints 95 ksi.
- 207 MPa for class 1 (jtefasteners.com). A320-10 prints 205.
- A320 L7M metric. Its only source (21food.cn) misprints another grade in the same guide.

## Data gaps
- Does not touch D-04 or D-08; both stay as PR 514 leaves them.
- Bolt yield still to type: A320 L7M and L43 metric, A320 class 2 metric except B8 at 20 to 25 mm and B8M to 20 mm, class 2 above 1-1/2 in or M36, ISO classes above M39. Friction and nut factors: no named source, stay typed.

## Findings, not changed here
- Input boxes sit at different heights when only some fields in a row show a source line. Shared layout, all pages.

## Screenshots
Short form, 3/4-10 UNC, A193 B7:
![Short form](screenshots/R9.6/bolt-short-form.png)
Detailed friction, M36 x 4:
![Detailed friction](screenshots/R9.6/bolt-detailed-friction.png)
Installation strength, 1-1/2 in 8UN, A193 B8M class 2:
![Installation strength](screenshots/R9.6/bolt-installation-strength.png)

## Handover
EXACT_NEXT_ACTION: owner reviews and decides on the merge.

# External pressure check (PIPE.EXTERNAL_PRESSURE.CHECK): basis and sources

Kernel: `pipe/external-pressure-ug28.js` (self-contained). Adapter: `adapters/pipe-external-pressure.js`.
Authority: **BENCHMARK_ONLY**. The ASME VIII Div 1 text and the Section II-D Subpart 3 charts and tables are
copyrighted and not on file; nothing here is Code or design authority.

## Method (ASME VIII Div 1 UG-28(c), cylinders)

| Step | Rule | Where it comes from |
|---|---|---|
| Wall | t = T̄·(1 − tol%) − c (or T̄ − tol − c) | Workbook row 27 |
| Ratios | Do/t; L/Do limited to 0.05 … 50 | UG-28(c)(1) Step 2; workbook row 32 |
| Factor A | Entered from Fig. G, or by equation (below). Do/t < 4: A = 1.1/(Do/t)², A ≤ 0.1 | UG-28(c)(2) Step 1; workbook row 36 |
| Factor B | Entered from the material chart, or B = A·E/2 where A falls left of the material line | UG-28(c)(1) Steps 4–6; workbook rows 39, 43 |
| Do/t ≥ 10 | Pa = 4B / (3·Do/t) | Workbook row 43 |
| Do/t < 10 | Pa1 = (2.167/(Do/t) − 0.0833)·B; Pa2 = 2S/(Do/t)·(1 − 1/(Do/t)); S = min(2·S_allow, 0.9·S_y); Pa = min(Pa1, Pa2) | Workbook rows 38–40, AK17 |

The user enters every factor, stress, E and tolerance. Nothing is defaulted.

## Factor A by equation (geometry only, material independent)

```
long cylinder:  A = 1.1·(t/Do)²                                   (= (t/Do)²/(1 − ν²), ν = 0.3)
short cylinder: A = 1.21·(t/Do)^1.5 / ((1 − ν²)^0.75 · (L/Do − 0.45·(t/Do)^0.5))
A = min(0.1, max(long, short)); if L/Do − 0.45·(t/Do)^0.5 ≤ 0, A = 0.1
```

The short-cylinder line is the Windenburg–Trilling collapse formula
P = 2.42·E·(t/D)^2.5 / ((1 − ν²)^0.75 · (L/D − 0.45·(t/D)^0.5)) rewritten as hoop strain A = P·Do/(2·t·E),
which is what Fig. G plots (Pa = 2AE/(3·Do/t) is the collapse pressure over 3). The long-cylinder floor is the
same as UG-28(c)(2) Step 1. Sources:

- D. F. Windenburg and C. Trilling, *Collapse by Instability of Thin Cylindrical Shells Under External Pressure*,
  US Experimental Model Basin / David Taylor Model Basin Report 385, July 1934:
  https://dome.mit.edu/handle/1721.3/48059
- W. M. Kirkland and C. R. Bett, *Simplified Formulas for External Pressure Design*, ASME PVP2022-78354 (ORNL),
  which shows the long-cylinder line λ = 3·D/t (A = π²/λ² ≈ 1.1·(t/D)²) is the vertical part of Fig. G and that the
  short-cylinder slope traces the diagonal curves: https://www.osti.gov/servlets/purl/1897867

### Check against public Table G values (acceptance band ±10 %, fixed before comparing)

| Reference | Do/t | L/Do | A (reference) | A (equation) | Diff |
|---|---|---|---|---|---|
| Table G quoted on Eng-Tips | 60 | 50 | 0.000306 | 0.0003056 | −0.1 % |
| Table G quoted on Eng-Tips | 80 | 50 | 0.000172 | 0.0001719 | −0.1 % |
| COMPRESS, LIGO spool B-5 | 214.37 | 2.290 | 0.000181 | 0.0001831 | +1.2 % |
| COMPRESS, LIGO spool B-5 | 124 | 2.290 | 0.000404 | 0.0004180 | +3.5 % |
| COMPRESS, LIGO spool B-6 | 318.69 | 0.890 | 0.000268 | 0.0002641 | −1.5 % |
| COMPRESS, LIGO spool B-6 | 195 | 0.890 | 0.000559 | 0.0005562 | −0.5 % |
| PVEng p.5 | 213.33 | 2.485 | 0.0001743 | 0.0001698 | −2.6 % |
| PVEng p.10 | 284.02 | 1.242 | 0.0002332 | 0.0002232 | −4.3 % |
| PVEng p.15 | 298.14 | 0.500 | 0.0005546 | 0.0005323 | −4.0 % |
| PVEng p.23 | 503.15 | 0.073 | 0.0023854 | 0.002174 | −8.9 % |
| PVEng p.33 | 360 | 0.688 | 0.0002938 | 0.0002862 | −2.6 % |
| PVEng p.38 | 311.69 | 0.961 | 0.0002537 | 0.0002523 | −0.6 % |
| Class slides, chart read | 20 | 12 | 0.0028 | 0.00275 | −1.8 % |
| Class slides, chart read | 32 | 1.75 | 0.0045 | 0.004295 | −4.6 % |
| Class slides, chart read | 48.08 | 1.81 | 0.0022 | 0.002232 | +1.5 % |

The equation is lower than the reference (conservative) in 12 of 15 points and at most 3.5 % higher. The largest gap
(−8.9 %) is near the bottom of Fig. G (L/Do 0.073). For a final design, enter A from Fig. G.

Reference sources:
- COMPRESS 5.x output, LIGO Vacuum Equipment Final Design Report Vol II Att. 3, Process Systems International, 1996:
  https://dcc-llo.ligo.org/public/0048/C960964/000/C960964-00-V%20%28Att.3%29.pdf
- Pressure Vessel Engineering Ltd, external pressure calculation set (ASME VIII-1 2007 A09), 2010:
  https://www.slideshare.net/IOANNISTZOURALAS1/externalpressurecalculationspdf
- UG-28 class slides: https://www.slideshare.net/ssuser3f7c9c/external-pressure-calcppt
- Eng-Tips, Factor A in ASME Section II: https://eng-tips.com/threads/factor-a-in-asme-section-ii-thk-for-external-pressure.500481

## Factor B (not built in)

Factor B depends on the material chart (CS-1, CS-2, HA-1 …) and temperature. No public tabulation of those charts
was found, so B is entered by the user. The only built-in rule is the code's elastic one, B = A·E/2, valid where A
falls left of the material line. An entered B more than 5 % above A·E/2 is flagged, because no chart lies above the
elastic line (the margin allows for the chart's E differing from the entered E).

## Benchmarks (tests/fixtures/external-pressure-ug28-cases.json)

- CRF-4-1 workbook `Extended calc2/External Pressure Calculation to ASME VIII Div1.xls` (AMEC, UG-28 July 2001),
  A333 Gr6 at 180 °C: all 13 pipe-size columns as saved, plus 5 variants recalculated by LibreOffice from the
  workbook's own formulas (Do/t < 10 with Pa1 and with Pa2 governing, and elastic B = 0 columns). Generator:
  `scripts/external-pressure-ug28-workbook-fixture.py`, assembler `scripts/external-pressure-ug28-fixture-assemble.py`.
  Pa matches to 1e-5 (the workbook's Do/t ≥ 10 branch uses 14.5 psi/bar, which is 0.026 % off exact units).
- COMPRESS (LIGO) 4 cases: Pa = 4B/(3·Do/t) reproduced to 0.0002 %. Class slides 2 cases within 0.2 % (Do/t rounding).

### Workbook findings

- The workbook's hand-read Factor A values are 0.46 to 0.67 times the Table G long-cylinder value 1.1/(Do/t)² for
  NPS 2 to 24 (all at L/Do = 50) and 1.14 times for NPS 42. The workbook result is reproduced with its own A and B.
- For NPS 24 and 42 the entered B (2100 psi) is 11 % above A·E/2 at the workbook's own A.
- NPS 42 with the Table G value of A (0.000119) and the elastic rule gives Pa = 1.59 bar, against 2.01 bar in the
  workbook, so that column overstates Pa by about 26 %. NPS 24 the other way: 3.61 bar against 2.64 bar.

## Not covered

Stiffening rings (UG-29/UG-30), cones and formed heads (UG-33), the required-thickness search, and material
chart data for Factor B.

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
| Do/t < 10 | Pa1 = (2.167/(Do/t) − 0.0833)·B; Pa2 = 2S/(Do/t)·(1 − 1/(Do/t)); S = min(k·S_allow, 0.9·S_y), k = 2 (VIII-1) or 1.5 (B31.3 304.1.3, when chosen); Pa = min(Pa1, Pa2) | Workbook rows 38–40, AK17; B31.3 rule below |

The user enters every factor, stress, E and tolerance. Nothing is defaulted.

## Factor A by formula (geometry only, material independent)

```
long cylinder:       A = 1.1·(t/Do)²                              (= (t/Do)²/(1 − ν²), ν = 0.3)
short, W–T:          A = 1.21·(t/Do)^1.5 / ((1 − ν²)^0.75 · (L/Do − 0.45·(t/Do)^0.5))
short, von Mises:    A = Pc·Do/(2·t·E), T = t/Do, x = (π/(2·L/Do))²,
                     Pc/E = 2T/(n² − 1 + x/2) · [1/(n²/x + 1)² + T²/(3(1 − ν²))·(n² − 1 + x)²], lowest over n ≥ 2
A = min(0.1, max(long, min(short W–T, bridged von Mises)))
```

- **Windenburg–Trilling (W–T)** is the collapse formula P = 2.42·E·(t/D)^2.5 / ((1 − ν²)^0.75 · (L/D − 0.45·(t/D)^0.5))
  rewritten as hoop strain A = P·Do/(2·t·E), which is what Fig. G plots (Pa = 2AE/(3·Do/t) is the collapse pressure over 3).
  It is a smooth fit and does not follow the change of lobe number.
- **von Mises** is the elastic buckling pressure of a cylinder with simply supported ends under hydrostatic pressure, in the
  simplified form of Report 385, at the number of lobes that gives the lowest pressure. Its curve peaks where the lobe
  number changes. Table G runs under those peaks, so each peak is bridged by the straight line on log–log axes that touches
  the curve on both sides.
- **The lower of the two** is used, so no result is higher than with W–T alone, which was the only short-cylinder formula
  until PR 581. Code: `pipe/external-pressure-factor-a.js`. The stored method name stays `WINDENBURG_TRILLING_EQUATION`, so
  saved cases still open.

Sources:

- D. F. Windenburg and C. Trilling, *Collapse by Instability of Thin Cylindrical Shells Under External Pressure*,
  US Experimental Model Basin / David Taylor Model Basin Report 385, July 1934:
  https://dome.mit.edu/handle/1721.3/48059
- W. M. Kirkland and C. R. Bett, *Simplified Formulas for External Pressure Design*, ASME PVP2022-78354 (ORNL),
  which shows the long-cylinder line λ = 3·D/t (A = π²/λ² ≈ 1.1·(t/D)²) is the vertical part of Fig. G and that the
  short-cylinder slope traces the diagonal curves: https://www.osti.gov/servlets/purl/1897867

### Check against public Table G values (acceptance band ±10 %, fixed before comparing)

| Reference | Do/t | L/Do | A (reference) | A (formula) | Diff | W–T alone, before |
|---|---|---|---|---|---|---|
| Table G quoted on Eng-Tips | 60 | 50 | 0.000306 | 0.0003056 | −0.1 % | −0.1 % |
| Table G quoted on Eng-Tips | 80 | 50 | 0.000172 | 0.0001719 | −0.1 % | −0.1 % |
| COMPRESS, LIGO spool B5 | 214.37 | 2.2903 | 0.000181 | 0.0001736 | −4.1 % | +1.2 % |
| COMPRESS, LIGO spool B5 | 124 | 2.2903 | 0.000404 | 0.0003947 | −2.3 % | +3.5 % |
| COMPRESS, LIGO spool B6 | 318.69 | 0.8897 | 0.000268 | 0.0002603 | −2.9 % | −1.5 % |
| COMPRESS, LIGO spool B6 | 195 | 0.8897 | 0.000559 | 0.0005484 | −1.9 % | −0.5 % |
| PVEng p5 | 213.33 | 2.485 | 0.0001743 | 0.0001604 | −8.0 % | −2.6 % |
| PVEng p10 | 284.02 | 1.242 | 0.0002332 | 0.0002177 | −6.7 % | −4.3 % |
| PVEng p15 | 298.14 | 0.5 | 0.0005546 | 0.00053 | −4.4 % | −4.0 % |
| PVEng p23 | 503.14 | 0.073 | 0.002385 | 0.002147 | −10.0 % | −8.9 % |
| PVEng p33 | 360 | 0.688 | 0.0002938 | 0.0002839 | −3.4 % | −2.6 % |
| PVEng p38 | 311.69 | 0.961 | 0.0002537 | 0.0002481 | −2.2 % | −0.6 % |
| Class slides, chart read EX1 | 20 | 12 | 0.0028 | 0.00275 | −1.8 % | −1.8 % |
| Class slides, chart read EX2 | 32 | 1.75 | 0.0045 | 0.004051 | −10.0 % | −4.6 % |
| Class slides, chart read EX3 | 48.08 | 1.81 | 0.0022 | 0.002114 | −3.9 % | +1.5 % |

The formula is below every reference. Two points, PVEng p23 and class slides EX2, are 10.0 % low, just inside the ±10 % band
(−9.999 % and −9.985 %). The band was not changed. The PVEng and LIGO values are interpolated between table points, which
reads above the table's own curve; the slide values are chart readings.

### Wider check against Table G (27 Dec 2026)

140 Table G points (Do/t 150 to 1000) from the owner's II-D Metric extracts, compared outside the repository. The table
values stay out of the repository (owner decision R10.11); only the ranges are given. Plus means the formula reads high,
which raises Pa.

| L/Do | Points | Formula now | W–T alone, before |
|---|---|---|---|
| below 0.1 | 28 | −0.2 % to +0.3 % | +0.2 % to +57.8 % |
| 0.1 to 0.3 | 25 | −0.2 % to +0.3 % | −0.1 % to +3.5 % |
| 0.3 to 1 | 24 | −0.8 % to +0.2 % | +0.1 % to +1.0 % |
| 1 to 5 | 25 | −4.8 % to −0.7 % | +0.5 % to +6.2 % |
| 5 to 15 | 25 | −5.1 % to +0.1 % | +2.8 % to +15.3 % |
| 15 to 50 | 13 | −4.1 % to +0.2 % | −4.1 % to +15.2 % |

- Formula now: within −5.1 % to +0.3 %, median −0.1 %. W–T alone: −4.1 % to +57.8 %, median +1.1 %, high at 130 of 140.
- Away from the lobe changes the von Mises value agrees with the table to its printed rounding, which is why it is trusted.
- Below Do/t 150 only the six public values above are on file. The formula is 0 to 10 % below them, so the lower of the two
  formulas is kept there as well.

### Change in results (Do/t 4 to 1000, L/Do 0.05 to 50)

No result rises. The largest drop in A, and in Pa where the pipe buckles elastically, is:

| Do/t | L/Do 0.05–0.1 | 0.1–0.3 | 0.3–1 | 1–5 | 5–15 | 15–50 |
|---|---|---|---|---|---|---|
| 4–10 | 0 | 0 | −3 % | −11 % | 0 | 0 |
| 10–20 | 0 | −4 % | −4 % | −12 % | 0 | 0 |
| 20–40 | 0 | −16 % | −3 % | −13 % | −13 % | 0 |
| 40–80 | −35 % | −21 % | −3 % | −13 % | −13 % | 0 |
| 80–150 | −51 % | −10 % | −2 % | −11 % | −13 % | 0 |
| 150–300 | −37 % | −4 % | −2 % | −10 % | −13 % | −12 % |
| 300–1000 | −11 % | −1 % | −2 % | −9 % | −13 % | −13 % |

Thick or short pipe yields before it buckles, so Pa falls less there. With the Annex 3-D B for A333 Gr 6 at 180 °C the drop is
about 4 % at most below Do/t 40 and about 2 % at most for L/Do below 1 at Do/t 40 to 1000.

Reference sources:
- COMPRESS 5.x output, LIGO Vacuum Equipment Final Design Report Vol II Att. 3, Process Systems International, 1996:
  https://dcc-llo.ligo.org/public/0048/C960964/000/C960964-00-V%20%28Att.3%29.pdf
- Pressure Vessel Engineering Ltd, external pressure calculation set (ASME VIII-1 2007 A09), 2010:
  https://www.slideshare.net/IOANNISTZOURALAS1/externalpressurecalculationspdf
- UG-28 class slides: https://www.slideshare.net/ssuser3f7c9c/external-pressure-calcppt
- Eng-Tips, Factor A in ASME Section II: https://eng-tips.com/threads/factor-a-in-asme-section-ii-thk-for-external-pressure.500481

## Factor B

### What the web has, and why no chart table is copied here

Section II-D Subpart 3 (Table G and the material charts CS-1, CS-2, HA-1 …, with their tabular values) is
copyrighted by ASME. The full tables found on the web are copies of the code book on document-sharing sites, not
published for reuse, so they are not copied into this public repository. Open-source pressure-vessel projects take the
same line (e.g. PressureVesselCore's NOTICE: "The source tree excludes ASME publications … extracted tabular and curve
data", https://github.com/lyullee/pressure-vessel-core). No openly licensed tabulation of the material charts was found.

### Three ways to get B

1. **ENTERED_MATERIAL_CHART**: read B from your licensed Section II-D chart for the material and temperature.
2. **ELASTIC_LEFT_OF_MATERIAL_LINE**: B = A·E/2 (the code's rule left of the material line).
3. **DIV2_ANNEX_3D_TANGENT_MODULUS** (chart-free estimate, `external-pressure-material-curve.js`): ASME VIII Div 2
   Annex 3-D stress-strain curve from E, yield and tensile strength at design temperature and a material class
   (Table 3-D.1 constants), then the Div 2 4.4.3 tangent-modulus rule: σ with σ/Et(σ) = A, not more than Sy, and
   B = σ/2. Ported from the public-domain (Unlicense) implementation in thepvguy/calctoys
   (`src/Cylinder/Calculations/Div2/Div2Annex3_D.py`, `Div2Part4_4_general.py`): https://github.com/thepvguy/calctoys.
   The secant reading (B = σ/2 at total strain A) was also tried and is 27–30 % above the chart in the plastic range,
   so it is not offered.

An entered B more than 5 % above A·E/2 is flagged, because no chart lies above the elastic line.

### Check of the Annex 3-D estimate against public chart points (band +2 % / −20 %, set after a first look)

| Set | Material data used | Points | Model vs chart |
|---|---|---|---|
| Workbook, CS-2 at 180 °C (A333 Gr 6) | E 192805, Sy 209.49 MPa (workbook), Su 415 MPa (ASTM minimum) | 10 | −0.1 % … −14.9 % |
| PVEng, HA-1 at 150 °F (SA-240 304) | E 27.65×10⁶ psi (chart elastic slope), Sy 30, Su 75 ksi (ASTM room-temperature minimums) | 7 | −0.6 % … −9.6 % |
| Class slides, CS-2 at 300 / 500 °F | Not asserted: no yield at temperature given | 3 | +19 % with room-temperature Sy |

The estimate is below the chart (conservative) at every asserted point. The slides show the sensitivity: with
room-temperature yield instead of yield at 500 °F, B comes out 19 % high, so the yield and tensile strength at
design temperature must be entered (Section II-D Tables Y-1 and U).

### Chart-free run on the workbook geometry (formula A + Annex 3-D B), for information

| NPS | 2 | 3 | 4 | 6 | 8 | 10 | 12 | 14 | 16 | 18 | 20 | 24 | 42 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Workbook Pa, bar | 88.7 | 55.5 | 45.9 | 34.0 | 17.6 | 13.8 | 9.9 | 6.5 | 4.3 | 2.9 | 4.3 | 2.6 | 2.0 |
| Chart-free Pa, bar | 99.2 | 58.2 | 46.6 | 33.9 | 21.9 | 17.7 | 14.4 | 10.1 | 6.9 | 4.9 | 6.2 | 3.6 | 1.6 |

The differences come mainly from the workbook's low Factor A readings (below); NPS 42 is the one column where the
workbook is higher.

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

## Stress limit for Do/t < 10: VIII-1 or B31.3

The user chooses the rule in "Stress limit rule for Do/t < 10":

- `ASME_VIII_1_UG_28`: S = lesser of 2 × the allowable stress and 0.9 × yield. Unchanged. Left unselected, this rule applies and
  the result carries the warning `THICK_WALL_STRESS_RULE_NOT_CHOSEN`, so earlier saved cases give the same Pa.
- `ASME_B31_3_304_1_3`: S = lesser of 1.5 × the B31.3 Table A-1 stress and 0.9 × yield.

The 1.5 × was read on a public page that quotes B31.3 304.1.3
(https://www.piping-world.com/calculation-for-straight-pipe-under-external-pressure). The Code text is not on file, so the engineer
has to confirm it. The full stress is entered for either rule. PR 581 told users to enter 0.75 × the stress; that advice is
gone, and the B31.3 result warns against reducing the stress twice. A case saved with the 0.75 × stress and no rule still
gives the B31.3 limit, because 2 × 0.75 = 1.5.

## Not covered

Stiffening rings (UG-29/UG-30), cones and formed heads (UG-33), the required-thickness search, and Section II-D
chart data for Factor B (not copied; see above).

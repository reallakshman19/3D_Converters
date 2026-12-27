# Flange leakage, ASME III NC-3658.3 — basis note

Calc: `FLANGE.LEAKAGE.CHECK`. Kernel: `flange/nc3658-3.js`. Adapter: `adapters/flange-leakage-nc3658.js`.
Authority: **BENCHMARK_ONLY** (`codeCompliance=false`, `designAuthority=false`). The licensed ASME Section III text is not on
file; the equations below are as quoted by the sources listed, which agree with each other.

## Method

NC-3658.3 covers flanged joints in Class 2 piping where flanges, bolting and gaskets are ASME B16.5 items and the bolting
has an allowable stress S at 100 °F (38 °C) of at least 20,000 psi (137.895 MPa).

| Item | Equation | Source |
|---|---|---|
| Eq. 12, Design / Levels A and B, sustained | Mfs ≤ 3125 (Sy/36,000) C Ab | CAESAR II [1], pipingtoolset [2], whatispiping [3], Ithaca workbook [4] (SI form) |
| Eq. 13, Design / Levels A and B, incl. dynamic | Mfd ≤ 6250 (Sy/36,000) C Ab (twice eq. 12) | [1], [2] |
| SI form | Mfs ≤ 21.7 (Sy/250) C Ab (N·mm, MPa, mm, mm²) | [4]; TRN-001 sheet [5] citing the CAESAR II SI implementation |
| Cap | Sy/36,000 (Sy/250) not taken greater than 1 | [1], [2], [3], [4] |
| Mfs, Mfd | Bending or torsional moment, considered separately; the larger governs | [1] ("whichever is greater"), [2] ("each considered separately") |
| Sy | Yield strength of the **flange** material at design temperature (Section II-D Table Y-1) | [1], [2], [3], [4] |
| C, Ab | Bolt circle diameter; total bolt area at the thread root (least section under stress) | [2], [3], [4], [5] |
| Pressure | Not above the flange rated pressure (Level A) | [2]; [1] runs Level A |
| CAESAR II stress form | S = 36,000 M / (C Ab 3125) ≤ min(Sy, 36,000), occasional ≤ 2 min(Sy, 36,000) | [1] |

The US constants are converted exactly (1 psi = 0.006894757 MPa): 3125 psi = 21.546 MPa, 36,000 psi = 248.21 MPa.
The SI form rounds these to 21.7 and 250. The ratio 21.7/250 equals 3125/36,000 to 0.01 %, so the two forms agree until
Sy passes 248 MPa; above 250 MPa (both capped) the SI form allows 0.71 % more. The user picks the form; neither is
defaulted.

The bolting gate is 20,000 psi converted exactly, 137.895 MPa, with an allowance of 1 in 100,000 so that the value typed to
three decimals is accepted. Until PR 581 it was coded as 138 MPa, which refused bolting listed at exactly 20,000 psi.

## Not done (left out on purpose)

- Level B pressure allowance (1.1 × rated) and the Level C / D equation (eq. 17,
  Mfd ≤ [11,250 Ab − (π/16) Df² Pfd] C (Sy/36,000)): only one public source [2] gives them.
- Other leakage methods: Blick / low-stress gasket (`FPF1-HC-008.E Flange Leakage Check.xlsm`, 12 cases — that workbook
  is Blick, not NC-3658.3), Kellogg equivalent pressure, UG-44(b) (its own calc), EN 1591-1, VIII-2 Part 4.16.
- Axial force and shear: not in NC-3658.3.
- No ASME or B16.5 table (yield strength, rating, bolt circle, root area) is stored. All are user inputs; workbook values
  appear as hints in the input help.

## Benchmarks

| Basis | Cases | Result |
|---|---|---|
| Ithaca NC-3658.3 workbook [4], cached values | 3 (NPS 3 Cl 1500 at 50 / 60 °C, NPS 12 Cl 2500 at 200 °C with Sy capped) + its MIN cell | 1e-12 |
| TRN-001 NC-3658.3 sheet [5] | N01–N03 (bending pass / fail, torsion governs), N04 missing component refused | sheet's 3 decimals |
| Published example [2] | NPS 6 Cl 300, Sy ratio 1 and 0.5: 120,272 and 60,136 in-lb | 4e-6 (published rounded) |
| CAESAR II stress form [1], hand | eq. 12, eq. 13, pressure above rating, low-strength bolting refused | 1e-9 / exact |

Fixture: `tests/fixtures/flange-leakage-nc3658-cases.json`, built by `scripts/flange-leakage-nc3658-fixture.py` from the
workbook. Validation report suite: `validation/suites/flange-leakage-nc3658.js`.

## Sources

1. Hexagon, CAESAR II Users Guide v13, NC-3658.3 flange check —
   https://docs.hexagonppm.com/r/en-US/CAESAR-II-Users-Guide/Version-13/335599
2. pipingtoolset.com, "Bolted Flange External Loads: Kellogg to VIII-2 Part 4.16" (NC-3658.3 section and NPS 6 Class 300
   worked example) — https://pipingtoolset.com/guides/bolted-flange-external-loads/
3. whatispiping.com, "Flange Leakage Evaluation based on NC 3658.3 Method" —
   https://whatispiping.com/flange-leakage-evaluation-based-on-nc-3658-3/
4. CRF-4-1 repository, `Stress tool box/Flange leakage/Ithaca NC-3658.3 Flange Allowables-D15C.xlsx`
   (FPF1-065A Rev 2, 2014) — https://github.com/reallakshman19/CRF-4-1
5. Owner's Drive workbook `TRN-001_NC3658_Kellogg_SourceData_Benchmarks_Rev1.xlsx`, sheet `02_NC3658_BENCHMARK`
   (public dimensions, synthetic loads and yield strength).

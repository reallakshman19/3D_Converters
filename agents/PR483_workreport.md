# UG-44(b) Rated Flange — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Finish `FLANGE.RATED_LOAD.UG44B`: benchmark it against the Rev.3 workbook and PV Elite C101, add 3D load entry, show workbook factors as hints. |
| Branch | `feat/eng-calc-ug44b-workbook` |
| Base commit | `main@7cfa4a1` |
| PR number | `#483` (draft) |
| Owner decision | 19 Dec 2026: "Start UG-44(b)". |
| Merge | Owner only. Merge commit, as on earlier PRs. |
| Solver changes | None. Kernel `flange/ug44.js` unchanged; no existing defaults changed. |
| Authority | BENCHMARK_ONLY. `codeCompliance=false`, `designAuthority=false`, `governingEligible=false`. |
| Validation | Focused Node tests PASS (40/40 across 5 UG-44/flange-master files). Real-browser check NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `converters/engineering-calculations/flange/ug44-face-loads.js` (new) | Resolves force/moment components at the flange face (model axes, flange axis ±X/±Y/±Z) into FE = opening axial force only and ME = in-plane resultant; reports torsion and shear. |
| `converters/engineering-calculations/adapters/flange-ug44.js` | ME/FE now optional; new optional flange axis + 6 components; `validateInput` requires exactly one complete set. Help text with workbook PR, FM and G values (hints only). New outputs: load entry used, ME and FE used. Method revision v2. |
| `docs/converters/engineering-calculations/…` (2 files) | Byte-identical mirror for the Pages console (test checks it). |
| `tests/fixtures/flange-ug44-workbook-rows.json` (new) | 84 rows from Rev.3 sheets #150/#300/#600/#900, inputs plus workbook LHS, RHS and verdict. |
| `tests/flange-ug44-workbook-benchmark.test.mjs` (new, 13 tests) | Workbook rows, PV Elite rows, component entry, hints, fail-closed load entry, no defaults, mirror parity. |
| `docs/engineering-calculations/flange-ug44-source-register.md` (+ `docs/docs` copy) | Benchmark section, anomalies, focused tests now RUN. |

## Sourced vs assumed

| Item | Value | Basis |
|---|---|---|
| Relationship | 16 ME + 4 FE G <= pi G^3 [(PR - PD) + FM PR]; Pmax = min(PR, (1+FM) PR - ext. eq. pressure) | Existing kernel; Rev.3 workbook; PV Elite C101 report |
| pi | exact | Workbook uses 3.14 (RHS 0.05% lower); kernel keeps exact pi |
| PR, FM, G, PD | user-entered, no defaults | Table UG-44-1 / B16.5 ratings not in the controlled package |
| FM hint table | Cl150 1.2/0.6; Cl300, Cl600 0.5/0.1; Cl900 0.5/0.3/0.1 (bands at NPS 12, 24) | Workbook only, help text |
| G hint | mean of gasket ID and OD | Workbook formula; matches PV Elite within 0.05 mm for 5 sizes |
| ME from components | in-plane resultant; workbook sqrt(ME^2+ME^2) is the special case Mx = My | Workbook formula |
| FE from components | tension along the flange axis only; closing force = 0 | PV Elite note ("axial force must put the nozzle in tension") |
| Sign convention | Loads applied by the attached piping on the flange; axis points from vessel into the pipe | Stated in help text; assumption to confirm |
| Static head | not added; user includes it in PD | Workbook adds SG x h x 9.80665 kPa/m |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| 84 Rev.3 rows: LHS 1e-12 rel | PASS | Independent (workbook formulas) |
| 84 Rev.3 rows: RHS x 3.14/pi, 1e-12 rel | PASS | Independent (workbook formulas) |
| 84 Rev.3 rows: verdict through registry (66 OK / 18 ERROR) | PASS | Independent |
| 82 formula rows via component entry = resolved entry | PASS | Workbook ME-resolved formula |
| PV Elite C101, 6 distinct nozzles: LHS <0.08%, RHS 0.034-0.039% low, Pmax <1.4% | PASS | Cross-solver, rounded display |
| Workbook G/FM vs PV Elite (Cl300 NPS 2/4/6/8/12) | PASS | Cross-solver |
| Both / partial / no load sets → errors; missing PR, FM, G → INPUT_REQUIRED | PASS | Behavioural |
| Console request path, both entry modes, in Node | PASS | Implementation path |
| `engineering-*` + `flange-*` suites | 16 FAIL, identical set to main@7cfa4a1; 208 pass vs 195 | Pre-existing |
| Real browser | NOT_RUN | No browser in this runtime |

Command: `node --test tests/flange-ug44-workbook-benchmark.test.mjs tests/flange-ug44-core.test.mjs tests/flange-ug44-registry.test.mjs tests/flange-master-store.test.mjs tests/engineering-master-custody.test.mjs`

## Findings for the owner

- Rev.3 `#150` row 16 copies PV Elite nozzle A but has ME resolved 680.188 kN·m; the report shows 90.188 kN·m. Rev.3 `#300` row 20 has hand-entered loads of 150. Both kept and flagged.
- PV Elite nozzles F and J sit exactly on the limit (PD was set to their own Pmax). The kernel puts them 0.04% over; PV Elite says pass. Rounding only.
- The 4 existing PV Elite tests stay at 2%; display rounding of ME (integer N·m) limits nozzle B to about 1.4%.

## Overlap

No open PR touches these files.

## Highest risk

The component sign convention (load on the flange from the pipe, axis into the pipe). A reversed axis turns a closing force into an opening one. Mitigated by help text and by reporting the signed axial force.

## EXACT_NEXT_ACTION

Owner reviews PR #483; on "merge", mark ready and merge with a merge commit.

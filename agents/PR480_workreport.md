# NEMA SM23 nozzle load check — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `EQUIP.NEMA_SM23.LOAD_CHECK` from a blocked placeholder to a runnable registry entry with the full NEMA SM 23 individual and combined checks, benchmarked against the 4.1 NEMA SM23 workbook. |
| Branch | `feat/eng-calc-nema-sm23` |
| Base commit | `main@40c1dfd` (after PR #479 GRE Flange merge) |
| PR number | `#480` (draft) |
| Owner decision | 19 Dec 2026: "start with 1" (GRE → NEMA SM23 + API 617 → gas relief). |
| Merge | Owner only, merge commit. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`, `governingEligible=false`. |
| Validation | Focused Node tests PASS (26/26). Real-browser check NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `equipment/nema-sm23.js` (new, 160 lines, no imports) | Kernel: De, Dc, individual 3F + M ≤ F·500·De, combined 2Fc + Mc ≤ F·250·Dc, components ≤ F·{50,125,100,250,125,125}·Dc, moments transferred as Σ(M + r × F). Exact lbf / lbf·ft conversions. |
| `equipment/nema-axes.js` (new) | Model → NEMA axis rotation (x shaft, y vertical, z across), same as workbook columns N–V for Y- and Z-vertical models. |
| `adapters/equipment-nema-sm23.js` (new, 194 lines) | Registry adapter: `nozzles` array (NPS in, positionMm, forceN, momentNm), `modelVerticalAxis`, `equipmentCenterlineAxis`, `allowableIncreaseFactor` (required, no default). One check per nozzle, one combined resultant, six component checks. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #432 label). |
| `tabs/engineering-calculation-console-json-guidance.js` | Help + example for the `nozzles` table (console coverage test requires it). |
| `docs/…` mirror (7 files) | Byte-identical copies; test checks it. |
| `tests/equipment-nema-sm23-registry.test.mjs`, `tests/fixtures/nema-sm23-workbook-cases.json` (new) | Workbook benchmark (20 load cases), hand cases, rotation invariance, fail-closed, docs parity. |
| `tests/engineering-calculation-core.test.mjs` | NEMA removed from expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| Equations, De/Dc rules, component coefficients | Workbook `4.1 NEMA SM23_B-unp.xlsx` Rev B, sheet `NEMA SM-23` (Y14:AE14 individual, M793 Dc, H798:AD798 combined, Q948:AB948 limits); match the published NEMA SM 23 8.4.6 form |
| Moment transfer | Workbook AH:AP with sign table AU:BA; verified identical to r × F for all six pairs |
| Axis rotation | Workbook N:V (Y-up and Z-up branches) |
| Allowable increase factor | Workbook O7 = 21.5 (sample's project value). NEMA SM 23 = 1.0. Required input |
| Fixture source | CRF-4-1 (public) `Enhanced stress report/extended calc/4.1 NEMA SM23_B-unp.xlsx` |
| Not used | `NEMA-IN.xlsx`: De not stated (divides by 93.33) |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| 20 load cases × 6 values (120) via `calculateEngineering`, max rel diff 3.7e-6 (tolerance 1e-5, workbook rounds unit factors) | PASS | Independent (workbook cached values) |
| Hand: NPS 6, 500 lbf → 50 % / 66.7 % / 66.7 % | PASS | Independent (closed form) |
| Hand: 1 kN at 1 m → Mz 1 kN·m; Dc = (18+√208)/3; De rules | PASS | Independent |
| Rotation invariance +X vs +Z shaft | PASS | Physical invariant |
| Vertical centerline → INPUT_INVALID; missing factor → INPUT_REQUIRED | PASS | Behavioural |
| Wider engineering suites | 13 FAIL, same set as main | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Follow-on

API 617 (`EQUIP.API617.LOAD_CHECK`) will reuse this kernel with the 1.85 multiplier, on a branch stacked after this PR or rebased once it merges.

## Highest risk

Users entering CAESAR loads with the wrong vertical axis or centerline. Mitigated: both are required enums, a vertical centerline is refused, and the applied rotation is echoed in `provenance.axisMapping`.

## EXACT_NEXT_ACTION

Owner reviews PR #480; on "merge", merge with a merge commit.

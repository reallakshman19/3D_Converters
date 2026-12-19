# API 617 nozzle load check — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `EQUIP.API617.LOAD_CHECK` from a blocked placeholder to a runnable registry entry (Annex E SI form), reusing the NEMA SM23 kernel, benchmarked against both API 617 workbooks. |
| Branch | `feat/eng-calc-api617` |
| Base commit | `main@c0e8c59` (after PR #480 NEMA SM23) |
| PR number | `#481` (draft) |
| Owner decision | 19 Dec 2026: "start with 1"; PRs #479, #480 merged on "Merge PR 479/480". |
| Merge | Owner only, merge commit. |
| Solver changes | NEMA kernel generalised to coefficient bases; NEMA results unchanged (20-case benchmark passes). No existing default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`, `governingEligible=false`. |
| Validation | Focused Node tests PASS (60/60 incl. GRE, NEMA). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `equipment/nema-sm23.js` | `NOZZLE_LOAD_BASES` (NEMA_SM23_USC, API617_SI), `calculateNozzleLoadsOnBasis`, `calculateApi617NozzleLoads`; neutral result field names (`equivalentDiameter`, `combinedEquivalentDiameter`, `resultantForce`). Still no imports. |
| `adapters/equipment-nozzle-loads.js` (new) | Shared builder for both nozzle-load adapters (inputs, outputs, checks, axis rotation). |
| `adapters/equipment-nema-sm23.js` | Now a config on the builder; same id, inputs, outputs and limitations text. |
| `adapters/equipment-api617.js` (new) | API 617 config: DN mm sizes, `allowableMultiplier` (required). |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder. |
| `tabs/engineering-calculation-console-json-guidance.js` | Nozzle table help/example for API 617. |
| `docs/…` mirror | Byte-identical copies; tests check them. |
| `tests/equipment-api617-registry.test.mjs`, `tests/fixtures/api617-workbook-cases.json` (new) | Two-workbook benchmark, hand case, NEMA cross-check, fail-closed, docs parity. |
| `tests/equipment-nema-sm23-registry.test.mjs` | Two intermediate field names renamed (values unchanged). |
| `tests/engineering-calculation-core.test.mjs` | API 617 removed from expected-blocked list. |

## Sourced vs assumed

| Item | Value | Basis |
|---|---|---|
| Individual | FR + 1.09·MR ≤ 54.1·De | Master workbook M27/O27; = 1.85 × NEMA in SI within 0.2 % |
| Combined | Fc + 1.64·Mc ≤ 40.4·Dc | Metric-kg workbook N80 (1.64); master X52 uses **1.6** (deviation, see below) |
| Components | 16.1 / 40.5 / 32.4 / 24.6 / 12.3 / 12.3 Dc | Master M50:Y50 |
| De, Dc | DN ≤ 200 → DN else (400+DN)/3; Dc ≤ 230 → Dc else (460+Dc)/3 | Master note S5:S6, C44; kg sheet U32 |
| Workbook deviations | master uses 1.6·Mc; master AN/AP y-offset terms have wrong sign (no effect, Dy = 0) | Recorded, kernel uses 1.64 and r × F |
| Multiplier | user input; workbooks used 3.24 (API) / 6 (NEMA) | project values |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| Master 13 load cases: individual %, Fc, Mc, 6 components %, Dc at 1e-12 | PASS | Independent (workbook cached values) |
| Master combined resultant recomputed with 1.64 from workbook Fc, Mc at 1e-12; ≥ workbook 1.6 value | PASS | Independent inputs, Annex E coefficient |
| Metric-kg workbook (4 nozzles, f = 6): 11 values within 0.5 % (max 0.34 %) | PASS | Independent, constant-rounding tolerance |
| Hand case DN 150 at 100 % | PASS | Closed form |
| API vs 1.85 × NEMA (8 in / DN 200) ratio in (1, 1.02) | PASS | Cross-method |
| NEMA 20-case benchmark after refactor | PASS | Regression |
| Wider engineering suites | 13 FAIL, same set as main | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Highest risk

The 1.64 vs 1.6 combined coefficient: anyone comparing with the master workbook will see up to 1.8 % higher combined utilization here. Stated in the PR and the report.

## EXACT_NEXT_ACTION

Owner reviews PR #481; on "merge", merge with a merge commit. Then gas relief reaction on a new branch from main.

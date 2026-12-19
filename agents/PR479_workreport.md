# GRE Flange registry entry — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `FLANGE.GRE.CHECK` from a blocked placeholder to a runnable registry entry, backed by the existing GRE equivalent-pressure kernel and benchmarked against the recovered workbook. |
| Branch | `feat/eng-calc-gre-flange` |
| Base commit | `main@a0e4984` |
| PR number | `#479` (draft) |
| Owner decision | 19 Dec 2026: "start with 1" (GRE Flange, then NEMA SM23 + API 617, then gas relief reaction). |
| Merge | Owner only. Merge commit, as on earlier PRs. |
| Solver changes | None. Kernel `flange/legacy-gre-equivalent-pressure.js` unchanged; no existing defaults changed. |
| Authority | BENCHMARK_ONLY. `codeCompliance=false`, `designAuthority=false`, `governingEligible=false`. |
| Validation | Focused Node tests PASS (42/42). Real-browser check NOT_RUN (no browser in runtime). |

## What changed

| File | Why |
|---|---|
| `converters/engineering-calculations/adapters/flange-gre.js` (new, 230 lines) | Registry adapter. 15 inputs: flange rating, qualified-pressure multiplier, base part factor f2, three load-category multipliers, mean gasket diameter, design and hydrotest pressure (gauge), axial force and bending moment for design, sustained and hydrotest. Outputs per-case equivalent and allowable pressure, governing case and utilization, plus one check per case. |
| `default-registry.js` | Adds the GRE definition to the active list. |
| `pending-definitions.js` | Removes the `FLANGE.GRE.CHECK` placeholder (stale issue #433 label). |
| `index.js` | Exports `FLANGE_GRE_ENGINEERING_CALCULATION_DEFINITION` / `_ID`. |
| `docs/converters/engineering-calculations/…` (same 4 files) | Byte-identical mirror so the Pages console gets the entry; a test checks it. |
| `tests/flange-gre-registry.test.mjs` (new) | Registry, 10 workbook rows through the central engine, hand case, fail-closed checks, docs mirror parity. |
| `tests/engineering-calculation-core.test.mjs` | GRE removed from the expected-blocked list; asserts it is no longer blocked. |

## Sourced vs assumed

| Item | Value | Basis |
|---|---|---|
| Equivalent pressure | P + 16M/(πG³) + 4·abs(F)/(πG²) | Recovered `FLANGE LEAKAGE CHECK GRE.xls` (kernel source register) |
| Allowable | part factor × qualified pressure | same workbook |
| Qualified-pressure multiplier | 2 | workbook; help text only, required input |
| f2 and category multipliers | 0.56; 1.24 / 1.0 / 1.33 | workbook; help text only, required inputs |
| Sustained case pressure | design pressure | workbook layout |
| Memo KRO/604201v0 | not in package | reason state stays BENCHMARK_ONLY, not SCREENING |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| 10 workbook rows × 3 cases via `calculateEngineering` with barg/mm units, 1e-12 rel | PASS | Independent (recovered workbook values in existing fixture) |
| Hand case G = 0.5 m, 1.0 bar bending + 0.5 bar axial, hydro FAIL at 1.65/1.6 | PASS | Independent (closed form) |
| Missing `basePartFactor` → `INPUT_REQUIRED`; `bara` → `INPUT_UNIT_UNSUPPORTED` | PASS | Behavioural |
| Existing GRE kernel suites (2 files) at PR head | PASS | PR738 next gate asked for exact-head execution before registration |
| Console request path (`buildEngineeringConsoleRequest` → engine) in Node | PASS | Implementation path |
| Wider `engineering-calculation-*` + `flange-*` suites | 13 FAIL, identical set to main@a0e4984 | Pre-existing; not touched |
| Real browser | NOT_RUN | No browser in this runtime |

Command: `node --test tests/flange-gre-registry.test.mjs tests/flange-legacy-gre-equivalent-pressure.test.mjs tests/flange-legacy-gre-equivalent-pressure-workbook-rows.test.mjs tests/flange-ug44-registry.test.mjs`

## Overlap

Open PRs touching `converters/engineering-calculations/default-registry.js` or `pending-definitions.js`: none found at creation. Follow-on NEMA SM23 / API 617 / relief PRs will edit the same two files; merge in order or rebase.

## Highest risk

Users may read the help-text workbook factors as approved values. Mitigated: no defaults, limitations text and BENCHMARK_ONLY badge.

## EXACT_NEXT_ACTION

Owner reviews PR #479; on "merge", merge with a merge commit. Then continue with NEMA SM23 on a new branch from main.

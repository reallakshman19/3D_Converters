# Gas / vapour relief valve reaction force — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `RELIEF.GAS.REACTION_FORCE` from a blocked placeholder to a runnable registry entry (API 520 Part II open discharge, closed-system and dynamic forces), benchmarked against the RVCalc and Gas Flow Rev A workbooks. |
| Branch | `feat/eng-calc-gas-relief` |
| Base commit | `main@c0e8c59` |
| PR number | `#482` (draft) |
| Owner decision | 19 Dec 2026: "start with 1" (GRE → NEMA SM23 + API 617 → gas relief). |
| Merge | Owner only, merge commit. Same registry lines as PR #481: rebase whichever merges second. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`. Load calculation: no checks, `assessment=null`. |
| Validation | Focused Node tests PASS (7/7). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `relief/gas-reaction.js` (new, 98 lines, no imports) | F1, P2, F2 by API 520 Part II US customary equations from SI inputs; F3 = W²·(8314.46/M)·T/(Ps·A); F4 = DLF·F1; governing case. |
| `adapters/relief-gas-reaction.js` (new, 136 lines) | Registry adapter: 9 scalar inputs with units (mass flow, temperature, k, MW, set pressure gauge, atmospheric absolute, exit area, closed-system flow area, DLF), 8 outputs, warning when P2 ≤ atmospheric. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #430 label). |
| `docs/…` mirror (5 files) | Byte-identical copies; test checks it. |
| `tests/relief-gas-reaction-registry.test.mjs`, `tests/fixtures/gas-relief-reaction-workbook-cases.json` (new) | Three workbook cases, hand case, fail-closed, docs parity. |
| `tests/engineering-calculation-core.test.mjs` | Gas relief removed from expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| F1 = (W/366)·√(kT/((k+1)M)), P2 = W/(366·A)·√(T/(k(k+1)M)) − Patm, F2 = P2·A | RVCalc `Imperial` O30, AT30, O33 (API 520 Part II form) |
| F3 = W²RT/(Ps·A) | RVCalc AT33 (orifice area) and Gas Flow Rev A F3 (valve inlet area); workbook method |
| F4 = 2·F1 | RVCalc AT36, Gas Flow Rev A F4; factor made a required input |
| Set pressure without overpressure | RVCalc note 1 |
| Not used | Gas Flow Rev A F2 (different method); `9.4_AIV Closed RV Calc.xls` (AIV PWL, not reaction force) |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| RVCalc Imperial F1, P2, F2, F1+F2, F4 at 1e-12 | PASS | Independent (workbook) |
| RVCalc Imperial F3 within 0.1 % (sheet R = 1545.3/M, g = 32.2) | PASS | Independent, constant rounding |
| RVCalc Metric F1, F4 within 0.4 % (129), P2 within 0.2 % (36), F2 = 0, F3 at 1e-5 | PASS | Independent, constant rounding |
| Gas Flow Rev A F1, F4 at 1e-12; F3 within 0.2 % (R = 1544/M) | PASS | Independent |
| Hand case F3 = ρv²A | PASS | Closed form |
| Missing DLF → INPUT_REQUIRED; k ≤ 1 → INPUT_INVALID | PASS | Behavioural |
| Wider engineering suites | 13 FAIL, same set as main | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Highest risk

F3 and F4 are workbook methods, not API 520 equations; the limitations text says so and DLF is user supplied.

## EXACT_NEXT_ACTION

Owner reviews PR #482; on "merge", rebase on main if PR #481 merged first, then merge with a merge commit.

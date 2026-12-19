# Liquid relief valve reaction force — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `RELIEF.LIQUID.REACTION_FORCE` from a blocked placeholder to a runnable registry entry (Bernoulli velocity + momentum force, dynamic force, components), benchmarked against the ITHACA Liquid Relief and AMEC Liquid Flow Rev A workbooks. |
| Branch | `feat/eng-calc-liquid-relief` |
| Base commit | `main@199a0d5` |
| PR number | `#484` (draft) |
| Owner decision | 19 Dec 2026: "Start liquid relief". |
| Merge | Owner only, merge commit. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`. Load calculation: no checks, `assessment=null`. |
| Validation | Focused Node tests PASS (7/7). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `relief/liquid-reaction.js` (new, no imports) | G = Gr·A/Ar; v = √(2(Ps−PD)/ρ); R = G·v; DLF·R; components at θ. |
| `relief/LIQUID_REACTION_BASIS.md` (new) | Method basis, public sources, workbook differences. |
| `adapters/relief-liquid-reaction.js` (new) | 8 required inputs with units, 9 outputs, warning when selected orifice < required. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #430 label). |
| `docs/…` mirror (5 files) | Byte-identical copies; test checks it. |
| `tests/relief-liquid-reaction-registry.test.mjs`, `tests/fixtures/liquid-relief-reaction-workbook-cases.json` (new) | Two workbook cases, hand case, fail-closed, warning, docs parity. |
| `tests/engineering-calculation-core.test.mjs` | Liquid relief removed from expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| v = √(2ΔP/ρ), R = G·v | ITHACA F40 (G/8.05·√(ΔP/ρ)) and Rev A F56 (G/8.0498·√(ΔP/ρ)·DLF); Rev A "Theory" section (Bernoulli + momentum). 8.0498 = 3600/√(2·10⁵). |
| No API equation | API 520 Part II covers gas/vapour only (public note in basis file). |
| G = Gr·A/Ar | ITHACA N29, Rev A H21 |
| DLF, discharge pressure, angle | Required inputs, no defaults; workbook 2.0, 0 bara, 45° in help |
| ITHACA ΔP | Sheet uses gauge Dp + 1 bar (outlet as 0 bara): entered as 21 bara / 0 bara |
| Not ported | CRF misc calc exit pressure thrust and velocity/flow modes (no source or benchmark) |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| ITHACA G exact; R within 3e-5 (8.05); Rv, Rh within 2e-4 (0.707) | PASS | Independent (workbook) |
| Rev A G exact; R, Rh, Rv within 1e-5 (8.0498) | PASS | Independent (workbook) |
| Hand case R = ρAjv² = ṁv | PASS | Closed form |
| Missing DLF → INPUT_REQUIRED; PD ≥ Ps, θ > 90, barg on absolute input → fail | PASS | Behavioural |
| Wider engineering suites | 21 FAIL, same set as main (211 vs 204 pass) | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Highest risk

Bernoulli with no losses and the workbooks' 0 bara discharge overstate the force (conservative). The method is a workbook method with no Code equation behind it; the limitations text says so.

## EXACT_NEXT_ACTION

Owner reviews PR #484; on "merge", mark ready and merge with a merge commit.

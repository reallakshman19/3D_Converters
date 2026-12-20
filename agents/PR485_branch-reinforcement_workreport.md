# Branch reinforcement (B31.3 304.3.3) — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `PIPE.BRANCH.REINFORCEMENT` from a blocked placeholder to a runnable registry entry (B31.3 304.3.3 area replacement, welded branch with or without pad), benchmarked against workbook PEC-EN-VSS-L-3478 Rev 0. |
| Branch | `feat/eng-calc-branch-reinforcement` |
| Base commit | `main@c1ab0e8` |
| PR number | `#485` (draft). `agents/PR485_workreport.md` already holds an older, unrelated report (SBC figures), so this one has a suffix. |
| Owner decision | 19 Dec 2026: "Branch reinforcement". |
| Merge | Owner only, merge commit. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`. One area check (PASS/FAIL), not design authority. |
| Validation | Focused Node tests PASS (11/11). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `pipe/branch-reinforcement.js` (new, no imports) | t (304.1.2 Eq. 3a), minimum walls, d1, d2, L4, A1..A4, weld trimming, verdict; refuses outside 304.3.1(b) and 304.1.2 envelopes. |
| `pipe/BRANCH_REINFORCEMENT_BASIS.md` (new) | Equations mapped to workbook cells, public cross-checks, workbook differences, scope. |
| `adapters/pipe-branch-reinforcement.js` (new) | Header/branch/pad inputs with units, weld basis enum, 12 outputs, 1 check, 5 warnings. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #428 label). |
| `docs/…` mirror (5 files) | Byte-identical copies; test checks it. |
| `tests/pipe-branch-reinforcement-registry.test.mjs`, `tests/fixtures/branch-reinforcement-workbook-cases.json` (new) | 27 workbook cases, B31.3 thickness API parity, fail-closed, weld bases, pad stress, docs parity. |
| `scripts/branch-reinforcement-workbook-recalc.py`, `scripts/branch-reinforcement-workbook-fixture.py` (new) | Regenerate the fixture from the workbook with LibreOffice. |
| `tests/engineering-calculation-core.test.mjs` | Branch reinforcement removed from expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| A1, A2, A3, d1, d2, L4, pad and weld areas | Workbook "Appendix 1. Calculation" cells T..AP (formulas read and reproduced; see basis note). |
| A3 stress ratio MIN(A3, A3·Sb/Sh) | Workbook AM. |
| Code-minimum weld throats | Workbook AD/AE: min(0.7T̄b, 6 mm), 0.5T̄r (B31.3 Fig. 328.5.4D, data sheet 6.9). |
| Scope limits | 304.3.1(b) as quoted in the workbook data sheet 6.3 to 6.5; 304.1.2 envelope as in `converters/b313-thickness`. |
| S, E, W, Y, c, mill tolerances | User-entered, no defaults; workbook values shown as hints. |
| Pad stress and pad mill tolerance | User-entered (workbook assumes header values, 6.6 and 6.7). Pad area reduced by Sr/Sh when lower: same ratio rule as A3; public B31.1 104.3.1(D) wording cited; B31.3 text not on file. |
| B31.3 Code text | Not on file, hence BENCHMARK_ONLY. |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| Filled case row 35 (DC-28014;S1A): A1 42.927, A2+A3+A4 690.600 mm², YES | PASS (exact, 1e-12) | Independent (workbook cached values) |
| 23 more cases, workbook recalculated by LibreOffice from its own formulas: all 15 intermediates and verdict | PASS (max rel diff 7e-14) | Independent (workbook formulas) |
| Coverage: angles 45/60/75/90, pad / no pad, c > 0, absolute and percent tolerance, Sb < Sh and Sb > Sh, E < 1, W < 1, d2 capped at Dh, pad wider than 2d2, partial and full weld trimming, 6 failing verdicts, negative A2 | PASS | Workbook |
| 3 workbook rows with Dh/Th ≥ 100 and Db/Dh ≥ 0.5 (workbook computes them) | Refused, OUTSIDE_METHOD_SCOPE | 304.3.1(b) |
| th, tb equal `calculateB313Thickness` on main | PASS | Existing API |
| Wider engineering suites (engineering, relief, equipment, flange, pipe) | 16 FAIL, same count as main (303 vs 293 pass) | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Out of scope

Multiple or closely spaced openings, extruded outlets (304.3.4), branch fittings and 304.3.2 exemptions, external pressure,
branch loads, elongated pads for angled branches, NPS/schedule and material-stress lookups (user enters D, T̄ and S).

## Highest risk

Workbook geometry for weld trimming (45° fillets cut by straight lines at L4 and d2) and the pad stress reduction are reproduced or
extended without the B31.3 text on file. Benchmark-only status and limitations say so.

## EXACT_NEXT_ACTION

Owner reviews PR #485; on "merge", mark ready and merge with a merge commit.

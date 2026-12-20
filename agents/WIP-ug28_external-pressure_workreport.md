# External pressure, ASME VIII Div 1 UG-28 (PIPE.EXTERNAL_PRESSURE.CHECK) — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `PIPE.EXTERNAL_PRESSURE.CHECK` from a blocked placeholder (CRF formula returned 0) to a runnable registry entry: UG-28(c) allowable external pressure of a cylinder, Do/t ≥ 10 and < 10. |
| Branch | `feat/eng-calc-external-pressure-ug28` |
| Base commit | `main@82eeb5e` |
| PR number | Draft PR (number in the PR; rename this file to `agents/PR<NUMBER>_…` on the next commit). |
| Owner decision | 20 Dec 2026: "then start UG-28" (after the validation-report icons work, PR #487). |
| Merge | Owner only, merge commit. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`. |
| Validation | Focused Node tests PASS (9/9). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `pipe/external-pressure-ug28.js` (new, no imports) | Wall, Do/t, L/Do limits, Factor A (entered or equation), Factor B (entered or A·E/2), Pa for Do/t ≥ 10 and Pa1/Pa2 for Do/t < 10, cross-checks. |
| `pipe/EXTERNAL_PRESSURE_UG28_BASIS.md` (new) | Method table, Factor A equation and sources, Table G comparison, workbook findings, scope. |
| `adapters/pipe-external-pressure.js` (new) | 14 inputs (none defaulted), 9 outputs, 1 check, 6 warnings. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #428 label). |
| `docs/…` mirror (5 files) | Byte-identical copies. |
| `tests/pipe-external-pressure-registry.test.mjs`, `tests/fixtures/external-pressure-ug28-cases.json` (new) | Workbook, public cases, Factor A band, branches, fail-closed. |
| `scripts/external-pressure-ug28-workbook-fixture.py`, `scripts/external-pressure-ug28-fixture-assemble.py` (new) | Regenerate the fixture from the CRF-4-1 workbook (LibreOffice recalculation) and add the transcribed public cases. |
| `tests/engineering-calculation-core.test.mjs` | External pressure removed from the expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| UG-28(c)(1)/(2) formulas | CRF-4-1 workbook formulas (rows 27–43); same as public worked examples. Code text not on file. |
| Factor A by equation | Windenburg–Trilling short cylinder + 1.1(t/Do)² long cylinder (DTMB Report 385, 1934; Kirkland & Bett PVP2022-78354). Within −8.9 % … +3.5 % of 15 public Table G / chart values. User chooses it explicitly; no default. |
| Factor B | Not built in (no public chart tabulation found). User enters it, or chooses B = A·E/2 (code elastic rule). |
| L | User-entered per UG-28(b); no head-depth logic. |
| Thickness basis | Nominal less mill tolerance less corrosion, as in the workbook. |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| 13 workbook columns as saved (NPS 2–42, A333 Gr6, 180 °C): Pa, Do/t, L/Do, t | PASS (Pa 1e-5; workbook uses 14.5 psi/bar, 0.026 % off exact units) | Workbook (independent) |
| 5 workbook variants recalculated by LibreOffice: Do/t < 10 with Pa1 governing (2), Pa2 governing (1), elastic B = 0 (2) | PASS (1e-5) | Workbook formulas (independent) |
| COMPRESS 5.x output, LIGO spools B-5/B-6, 4 cases: Pa from their A, B | PASS (0.0002 %) | Independent (public PDF) |
| Class-slide worked examples, 2 cases | PASS (≤ 0.2 %, slide rounds Do/t) | Independent (public slides) |
| Factor A equation vs 15 Table G / chart values, ±10 % band set before comparing | PASS (−8.9 % … +3.5 %) | Independent (COMPRESS, PVEng, Eng-Tips, slides) |
| Long-cylinder Table G at Do/t 60, L/Do 50 | PASS (0.2 %) | Independent |
| Fail-closed: missing A or B, both tolerances, A > 0.1, Do/t < 10 without stresses, elastic B without E | PASS | — |
| Wider engineering suites (71 files) | 8 files with failures, identical to main | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Findings

- Workbook Factor A values are 0.46–0.67 × the Table G long-cylinder value for NPS 2–24 and 1.14 × for NPS 42.
- NPS 24 and 42: the entered B is 11 % above A·E/2 (flagged). NPS 42 with Table G A and elastic B gives Pa 1.59 bar vs 2.01 bar in the workbook (≈ 26 % high in the workbook).

## Out of scope

Stiffening rings (UG-29/30), cones and heads (UG-33), required-thickness search, Factor B chart data.

## Validation report (PR #487)

The fixture keeps workbook, public worked and Factor A reference cases with expected values and tolerances, so a
`validation/suites/external-pressure.js` can map them once #487 is merged.

## Highest risk

Factor B depends on the user reading the right material chart; the kernel only checks it against the elastic line.
The Factor A equation is an approximation of Fig. G (−8.9 % … +3.5 % on public points).

## EXACT_NEXT_ACTION

Owner reviews the draft PR. After #487 merges, add the UG-28 validation suite. On the owner's "merge", mark ready and merge with a merge commit.

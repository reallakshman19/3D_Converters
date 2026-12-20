# Flange Leakage, ASME III NC-3658.3 — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Finish `FLANGE.LEAKAGE.CHECK`, scoped to ASME III NC-3658.3 only: kernel, registry adapter, benchmarks, basis note with source links, validation report suite. |
| Branch | `feat/eng-calc-flange-leakage-nc3658` |
| PR number | `#492` (draft) |
| Base commit | `main@e69d49b` (after PR #487 validation reports) |
| Owner decision | 20 Dec 2026: "Merge 487, then flange" (ranking option 1, flange leakage NC-3658.3 only). |
| Merge | Owner only, merge commit, as on earlier PRs. |
| Solver changes | New kernel and adapter only. No existing kernel, default or calc changed. Placeholder `FLANGE.LEAKAGE.CHECK` (issue #433 label) replaced. |
| Authority | BENCHMARK_ONLY. `codeCompliance=false`, `designAuthority=false`, `governingEligible=false`. |
| Validation | New test 8/8 PASS; validation report 13/13 cases (33 checks) PASS. Wider engineering/flange/pipe suites: same 16 failures as main. Real browser NOT_RUN. |

## What the calc does

- Eq. 12: Mfs ≤ 3125 (Sy/36,000) C Ab (sustained); eq. 13: Mfd ≤ 6250 (Sy/36,000) C Ab (including dynamic loads).
- SI form 21.7 (Sy/250) C Ab, as in the Ithaca workbook. The user picks US or SI form (no default); they differ by up to 0.71 % only where Sy > 248 MPa.
- Sy ratio capped at 1. Bending and torsion checked separately, larger governs. Moments entered resolved, or as Mx/My/Mz with the flange axis (missing component refused, not taken as 0).
- Pressure ≤ flange rated pressure (Level A).
- Refused: bolting allowable at 38 °C below 138 MPa (20,000 psi) → `METHOD_NOT_APPLICABLE` (NC-3658.1/.2 apply).
- Outputs also give the CAESAR II stress form S = 36,000 M / (C Ab 3125) and its allowable.

## Sourced vs user-entered

| Item | Basis |
|---|---|
| Equations, cap, Sy = flange yield at design T, bending/torsion separately, bolting gate | CAESAR II Users Guide v13; pipingtoolset.com guide; whatispiping.com; Ithaca workbook (links in `flange/NC3658_3_BASIS.md`) |
| C, Ab (root area), Sy, bolting S, rated and design pressure, moments | User inputs, no defaults. Workbook values as help-text hints only. No ASME/B16.5 table stored. |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| Ithaca NC-3658.3 workbook: 3 cached allowables (NPS 3 Cl1500 at 50/60 °C, NPS 12 Cl2500 at 200 °C, Sy capped) + MIN cell 14,888.33 N·m | PASS 1e-12 | Independent workbook |
| TRN-001 NC-3658.3 sheet N01–N03 (5 kN·m pass, 7 kN·m fail, 8 kN·m torsion governs) | PASS (sheet 3 decimals, largest 0.034 %) | Owner workbook |
| TRN-001 N04 missing Mz → refused | PASS | Owner workbook |
| pipingtoolset NPS 6 Cl300: 120,272 and 60,136 in-lb | PASS (4e-6, published rounded) | Published |
| CAESAR II stress form, eq. 13 = 2 × eq. 12, pressure above rating, low bolting refused | PASS 1e-9 | Hand from published equations |
| `node --test tests/flange-leakage-nc3658-registry.test.mjs` | PASS 8/8 | |
| `tests/engineering-calculation-validation-reports.test.mjs` | PASS (9 suites) | |
| `tests/engineering-*`, `flange-*`, `pipe-*` (296 tests) | 16 FAIL, same names as main (287 tests, 16 FAIL) | Pre-existing |
| Real browser | NOT_RUN | No browser in this runtime |

## Left out

- Level B pressure allowance (1.1 × rated) and Level C/D eq. 17: only one public source.
- FPF1-HC-008.E (12 cases) is the Blick low-stress-gasket method, not NC-3658.3. Kellogg, EN 1591, VIII-2 4.16 not done.
- Axial force and shear (not in NC-3658.3).

## Changed files

New: `flange/nc3658-3.js`, `flange/NC3658_3_BASIS.md`, `adapters/flange-leakage-nc3658.js`, `validation/suites/flange-leakage-nc3658.js`, `tests/fixtures/flange-leakage-nc3658-cases.json`, `tests/flange-leakage-nc3658-registry.test.mjs`, `scripts/flange-leakage-nc3658-fixture.py`, this report.
Edited: `default-registry.js`, `index.js`, `pending-definitions.js`, `validation/index.js`, `tests/engineering-calculation-core.test.mjs`, `tests/engineering-calculation-validation-reports.test.mjs`.
Mirrored byte-identical under `docs/` (runtime, basis note, fixture).

## Highest risk

Choosing the SI form with Sy above 250 MPa gives a 0.7 % higher allowable than the US form; both are shown in the help and basis note. Second: Ab must be the thread root area (e.g. 0.302 in² for 3/4 in), not the tensile stress area (0.334 in²), which would overstate the allowable by about 10 %.

## EXACT_NEXT_ACTION

Owner reviews; on "merge", mark ready and merge with a merge commit.

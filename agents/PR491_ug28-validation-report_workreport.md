# UG-28 in the validation report — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Add `PIPE.EXTERNAL_PRESSURE.CHECK` (UG-28, PR #488) to the calc validation reports from PR #487, so its shield icon, Validation tab and report run its benchmarks live. |
| Branch | `feat/eng-calc-ug28-validation-report` |
| Base commit | `main@e69d49b` |
| PR number | `#491` (draft). |
| Owner decision | 20 Dec 2026: "wire benchmark with validation report to icons. then start UG-28"; UG-28 to join the report once #487 merged. |
| Merge | Owner only, merge commit. |
| Solver changes | None. No kernel, adapter, registry entry, fixture value or default changed. |
| Validation | Validation-report test 15/15 PASS; UG-28 report 57/57 cases PASS. Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `validation/suites/external-pressure.js` (new) | Maps the existing UG-28 fixture to report cases (same mapping and tolerances as `tests/pipe-external-pressure-registry.test.mjs`). |
| `validation/index.js` | Registers the suite. |
| `docs/…` mirror (index, suite, fixture) | Byte-identical copies for the Pages build (the test checks it). |
| `tests/engineering-calculation-validation-reports.test.mjs` | Expects 57 UG-28 cases; suite file in the mirror check. |

## Cases (57)

| Group | Cases | Basis | Tolerance |
|---|---|---|---|
| Workbook columns + recalculated variants (Pa, Do/t, L/Do, t, verdict) | 18 | WORKBOOK | Pa 1e-5 (workbook 14.5 psi/bar matched), geometry 1e-12 |
| COMPRESS (LIGO) and class worked examples | 6 | PUBLISHED | 2e-4 / 2 % |
| Factor A equation vs Table G / chart values | 15 | PUBLISHED | ±10 % |
| Factor B Annex 3-D estimate vs chart points (workbook CS-2, PVEng HA-1) | 17 | WORKBOOK / PUBLISHED | within 20 % below and at most 2 % above |
| Do/t > 1000 refused | 1 | REFUSAL | exact code |

Mutation check: scaling Pa by 1.01 and B by 1.05 makes the report FAIL (29 cases).

## EXACT_NEXT_ACTION

Owner reviews the draft PR; on "merge", mark ready and merge with a merge commit.

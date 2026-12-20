# API 610 pump nozzle loads (Table 5) — Work Report

## PR Mission Control

| Field | Current state |
|---|---|
| Mission | Move `EQUIP.API610.NOZZLE_LOADS` from a blocked placeholder to a runnable registry entry (API 610 Table 5 component and resultant limits, SI). |
| Branch | `feat/eng-calc-api610` |
| Base commit | `main@e00ea4f` |
| PR number | `#486` (draft). `agents/PR486_workreport.md` already holds an older, unrelated report, so this one has a suffix. |
| Owner decision | 20 Dec 2026: "Start API 610"; then "search web for benchmark and complete". |
| Merge | Owner only, merge commit. |
| Solver changes | New kernel only. No existing solver or default changed. |
| Authority | BENCHMARK_ONLY; `codeCompliance=false`, `designAuthority=false`. |
| Validation | Focused Node tests PASS (29/29). Real browser NOT_RUN. |

## What changed

| File | Why |
|---|---|
| `equipment/api610.js` (new, no imports) | Table 5 base rows (NPS 2 to 16), axis frame, top/side/end row selection, 8 checks per nozzle. |
| `equipment/API610_BASIS.md` (new) | Table values, axis convention, CRF axis-match finding, scope. |
| `adapters/equipment-api610.js` (new) | Nozzles array, model vertical axis, pump arrangement, shaft axis, multiplier (no default); 4 outputs, 8 checks per nozzle, 3 warnings. |
| `default-registry.js`, `index.js`, `pending-definitions.js` | Register, export, remove placeholder (stale issue #432 label). |
| `tabs/engineering-calculation-console-json-guidance.js` | JSON example for the nozzles field (coverage test). |
| `docs/…` mirror (6 files) | Byte-identical copies; test checks it. |
| `tests/equipment-api610-registry.test.mjs`, `tests/fixtures/api610-crf-parity-cases.json` (new) | Table parity, CRF axis-match summary, CRF kernel parity, hand cases, rotation check, fail-closed, docs parity. |
| `scripts/api610-crf-parity-fixture.mjs` (new) | Regenerates the fixture from a CRF-4-1 checkout, running the CRF kernel as the oracle. |
| `tests/engineering-calculation-core.test.mjs` | API 610 removed from the expected-blocked list. |

## Sourced vs assumed

| Item | Basis |
|---|---|
| Table 5 values (NPS 2 to 16, N and N·m) | CRF-4-1 misc-calc master tables; all 144 rows are permutations of one base set per size. |
| API axes: X shaft, Z vertical, Y across | Public PASS/START-PROF help page "Loads on Nozzles and Equipment" (shaft = FX, vertical = FZ, radial = FY). |
| Top/side/end rows (axial force on the nozzle centerline) | Same pattern as the CRF rows for types 2, 3, 5 in a Z-up model. |
| FR, MR allowables | Root-sum-square of the components, as in the CRF kernel; Table 5 also lists them, rounded (not on file). |
| Vertical in-line axes (Y along nozzles, Z shaft, side row) | Assumed; warning `INLINE_AXIS_ASSIGNMENT_ASSUMED`. |
| Allowable multiplier | User-entered, no default. Help: 1.0 Table 5 as written; 2.0 only with Annex F or maker approval. |
| Table edition | Not labelled in CRF. The public guide cites API 610 12th edition; SI values match its USC table within rounding. |

## Evidence

| Check | STATUS | ORACLE |
|---|---|---|
| All 144 CRF table rows equal the kernel base rows (as sets) | PASS | CRF master tables |
| CRF axis-match against API convention: types 2, 3, 5 right only in Z-up; types 1, 4, 6, 7, 8 wrong in Y-up and impossible in Z-up | Recorded (exact counts asserted) | API axis convention |
| CRF kernel parity, types 2, 3, 5, Z-up, factors 1 and 2, 18 random load cases: every allowable, demand, pass flag, FR, MR and overall verdict | PASS (1e-12) | CRF kernel (`formulas/api-610.js`) |
| Public USC Table 5 (midstreamcalculator.com): all 9 sizes, top/side/end forces and moments | PASS (forces ≤ 0.4 %, moments ≤ 1 %, FR/MR ≤ 1.6 %) | Independent (public web page) |
| Public worked example, 6 NPS top nozzle: PASS, FR 538.5 lbf, MR 1374.8 ft·lbf; FX 900 lbf fails on FX | PASS | Independent (public web page) |
| Hand case, end-suction top-discharge, Y-up | PASS | Hand values |
| Hand case, vertical in-line, factor 2 | PASS | Hand values |
| Same pump in Y-up and Z-up models gives identical utilizations | PASS | Rotation invariance |
| Fail-closed: NPS 5 and 18, shaft on the vertical, no shaft, no multiplier, vertical in-line nozzle, bad vector, repeated id | PASS | — |
| Wider engineering suites (47 files) | 23 FAIL, same tests as main (475 vs 449 pass) | Pre-existing |
| Real browser | NOT_RUN | No browser in runtime |

## Out of scope

Annex F (F.1.2 b and c), USC table, sizes outside NPS 2 to 16, vertical suspended pumps, manufacturer limits.

## Highest risk

The only API 610 worked example is a public web page (one top nozzle, USC); no project calc was on file. The page's axis label (FY vertical) contradicts its own table; the kernel follows the table (Z vertical). The vertical in-line axis assignment is
assumed and flagged.

## EXACT_NEXT_ACTION

Owner reviews PR #486; on "merge", mark ready and merge with a merge commit.

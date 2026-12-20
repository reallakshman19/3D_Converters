# WIP-VIB-SBC-20261220 Work Report (`SBC PR-A` + `SBC PR-B`)

## Mission & Scope
- Reconcile controlled `reallaksh19/Common` EI AVIFF 2nd Edition sources (`sha1: 9d3eccc5...`, pp. 78–92, 170–177, 215–228) and Veridian `Energy-Institute-AVIFF---Worked-Examples.eit` (`Line 4`: `sbc = 0.66`), digitize `Figures T3-1..T3-4`, implement pure `Type 1–4` solvers (`Flowcharts T3-1..T3-9`), and promote `VIB.SBC.SMALL_BORE` to bounded `SCREENING` authority (`designAuthority = false`, `fitOnlyAccepted = false`).

## Current Implementation & Commits
1. Baseline `b516d54cf`: Option A SBC Type 1 workspace + Type 3 console host.
2. `SBC PR-A` `bca2a7d7b`: Qualified T3 master pack (`converters/vibration/masters/ei-aviff-sbc-t3-qualified.js`), pure Type 1–4 kernels (`converters/vibration/sbc/calculate-sbc.js`, `t3-geometry.js`, `t3-curves.js`, `t3-location.js`, `t3-actions.js`, `type1..4/calculate-type[1-4].js`), `Benchmarks/VibrationSBC/sbc-ei-worked-examples-v1.json`, `ValidationRecords/VibrationMasters/ei-aviff-sbc-t3-controlled-pdf-reconciliation-v1.json`.
3. `SBC PR-B` (this commit): Promoted `VIB.SBC.SMALL_BORE` via `converters/engineering-calculations/adapters/vibration-sbc.js`, moved from `PENDING` to `ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS`, registered `smallBoreConnections` in `converters/vibration/benchmark-registry.js`, linked `sbc` in `converters/vibration/eit/module-registry.js`, and mounted unified Type 1–4 Screening Panel + `.eit` v5 importer + SVG topology schematic in `tabs/vibration-integrity-sbc-screening-*`.

## Validation Basis
- `node --test tests/vibration-sbc-*.test.mjs tests/vibration-module-boundaries.test.mjs tests/engineering-calculation-console-static.test.mjs tests/engineering-calculation-console-fit-preflight.test.mjs tests/vibration-aiv-screening-release.test.mjs tests/vibration-multimechanism-validation-record.test.mjs tests/vibration-ei-mainline-aggregation.test.mjs` -> PASS (0 fail).
- `node --test tests/vibration-benchmark-registry.test.mjs`: `VIB-BREG-003` PASS (`['fit', 'aiv', 'smallBoreConnections']` READY); pre-existing unrelated `VIB-BREG-012` (`FIT-HAND` 4 vs 10 cases) unchanged.
- `node scripts/validate-vibration-worked-examples.mjs --catalogue Benchmarks/VibrationSBC/sbc-ei-worked-examples-v1.json` -> PASS (`EI-D5..D8` exit 0).
- `node scripts/validate-vibration-sbc-ui-actions-browser.mjs` -> PASS (`6` controls + `3` workflow groups, `0` console/HTTP errors, D5/EIT4/D6/D7/D8 + `.eit` replay + FIT_ONLY reject + Type-2 intermediate-support escalation).
- `node scripts/validate-vibration-sbc-type3-production-freeze-browser.mjs` (`PF-006`) -> PASS (`5` Chromium steps recorded).
- All modified runtime modules match `docs/` mirrors; all new JS modules `< 245` lines.

## Source Discrepancy & Invariants Preserved
- `Figure T3-4` (p. 92) bottom caption prints `LOF = 0.3` whereas Worked Example `D.7` (p. 223) evaluates `0.2`; runtime uses `0.2` per `D.7` and attaches `diagramBottomLabelNote` trace.
- `Advanced_Analysis@6111ddbc` candidate failure artifacts remain preserved in `ei-aviff-sbc-t3-candidate.js` & `t3-p0-source-gate.js` for auditability.
- `fitOnlyAccepted: false` (#429), explicit Type 1–4 confirmation, and Type 2/4 -> Type 3 intermediate-support fail-closed escalation enforced.

## EXACT_NEXT_ACTION
Execute Phase 2A (`HAZARD.BLAST.SCREENING` — 55% in 2 PRs) on a clean scoped feature branch (`MERGE_AUTHORITY = OWNER_ONLY`).

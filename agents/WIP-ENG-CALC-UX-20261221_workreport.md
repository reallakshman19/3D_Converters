# Work Report — WIP-ENG-CALC-UX-20261221

## Mission & Scope
Overhaul UX, UI database prefill, live parametric W3C SVG schematics, structured nozzle table editing, 1-click benchmark loading, and Input / Analysis / XLSX Parity validation ledger across all 10 `BENCHMARK_ONLY` calculators in **Engineering Calculations**:
- `PIPE.BRANCH.REINFORCEMENT`, `PIPE.EXTERNAL_PRESSURE.CHECK`
- `RELIEF.GAS.REACTION_FORCE`, `RELIEF.LIQUID.REACTION_FORCE`
- `EQUIP.API610.NOZZLE_LOADS`, `EQUIP.API617.LOAD_CHECK`, `EQUIP.NEMA_SM23.LOAD_CHECK`
- `FLANGE.GRE.CHECK`, `FLANGE.LEAKAGE.CHECK`, `FLANGE.RATED_LOAD.UG44B`

## Current Implementation & Reviewer Remediation (`#1`–`#8`)
1. **XSS Hardening & Cache Tokens (`#1`, `#8`)**: HTML-escaped all interpolated fields in `printValidationReport` (`tabs/engineering-calculation-validation-controller.js`) and `mountProductSurface` (`tabs/engineering-calculations-tab.js`); updated inner leaf `?v=20261221-engcalc-ux` cache tokens while preserving baseline `engineering-calculations-tab.js?v=20261214-pua1-r10-1` for PUA1/cache-chain parity.
2. **B31.3 & Catalog Accuracy (`#2`, `#8`)**: Added explicit `manufacturingRoute` (`SEAMLESS`, `EFW_100_PERCENT_RT`, `EFW_DOUBLE_BUTT`, `EFW_SINGLE_BUTT`) and intersected valid `(S, E, W, Y)` temperatures (`20/80/120/300/420 °C`) in `pipe-catalog.js` and `engineering-console-datasheet-bar.js`. Updated `UG44_BY_NPS` (`83` entries including `#300 NPS 30`) and `GRE_FLANGE_PRESETS` / `STARTER_SEEDS['FLANGE.GRE.CHECK']` to exact recovered workbook values (`20 barg × 2`, `base 0.56`, `1.24 / 1.0 / 1.33`).
3. **Stage 2 Analysis Telemetry & Benchmark Picker (`#3`, `#4`)**: Aligned `analysis-formatter.js` to actual adapter outputs (`diameterRatio`, `lengthRatio`, `utilization`, `governingNozzle`, `allChecksPass`, `individualUtilization`, `combinedResultantUtilization`, `intermediates.combined`) and removed the 60-option slice in `engineering-console-datasheet-bar.js`.
4. **XOR Method & Unit Safety (`#5`, `#6`)**: Added clearable `— Unselected —` option on `!field.required` enums, automatic clearing of incompatible UG-28 fields (`factorA`, `factorB`, `materialClass`, `tensileStrength`) when switching `factorAMethod`/`factorBMethod`, `tolBasis: 'PERCENT'` reset on pipe prefill, `pressureReference` validation before `from === to` short-circuit in `units.js`, `gauge`/`absolute` filtering on UI pressure dropdowns, and `pressureReference: 'gauge'` on `FLANGE.RATED_LOAD.UG44B` (`adapters/flange-ug44.js`, refactored `ug44Check()` <= 40L).
5. **SVG Unit Labels & Nozzle JSON Guard (`#7`, `#8`)**: Replaced hardcoded `kN*m`/`kN`/`mm`/`mm²` units in `flange-schematic.js` and `pipe-schematic.js` with active unit strings, and guarded malformed `nozzles` JSON in `engineering-nozzle-table-editor.js` / `mutateNozzleDraft` so table buttons disable without wiping user text.

## Validation PASS / FAIL Ledger
| Check | Scope | Result | Classification |
|---|---|---|---|
| `node --test tests/engineering-console-prefill.test.mjs tests/engineering-schematics-svg.test.mjs tests/engineering-validation-ledger.test.mjs tests/engineering-calculation-validation-reports.test.mjs tests/engineering-calculation-console-static.test.mjs tests/engineering-calculation-console-fit-preflight.test.mjs tests/app-content-scroll-layout.test.mjs tests/equipment-api610-registry.test.mjs tests/equipment-api617-registry.test.mjs tests/equipment-nema-sm23-registry.test.mjs tests/flange-gre-registry.test.mjs tests/flange-ug44-registry.test.mjs tests/flange-leakage-nc3658-registry.test.mjs tests/relief-gas-reaction-registry.test.mjs tests/relief-liquid-reaction-registry.test.mjs tests/branch-reinforcement-registry.test.mjs tests/pipe-external-pressure-registry.test.mjs tests/vibration-fit-release-gate.test.mjs tests/engineering-calculation-check-contract.test.mjs` | 19 suites: falsifiers `F1`–`F8`, XSS, B31.3 routes, Stage 2 telemetry, UG-28 XOR methods, `units.js` gauge/abs checks, nozzle JSON guard, validation suites, static/scroll, & all 10 domain suites | **`175 / 175 PASS`** (`0` fail) | `PASS` (after final code edit) |
| `node scripts/validate-engineering-benchmark-apps-browser.mjs` | Chromium E2E: all 10 `BENCHMARK_ONLY` calcs, `LTCS-A333-6` B31.3 prefill, UG-28 method switch (`ELASTIC_LEFT_OF_MATERIAL_LINE`), all 86 UG-44 benchmark options, bookmarked routes, sibling subtabs, `/`, `/docs/`, `1440×900`, `390×844` | **`ALL_E2E_CHECKS_PASSED`** (`0` console/page/HTTP errors, SVG `>= 14px`, mobile overflow `<= 4px`) | `PASS` (after final edit) |
| Architectural Hygiene & `docs/` Mirror Parity (`30` changed/added files) | Byte-identical `docs/` parity, `< 300` lines/file, `<= 40` lines/function, named exports only | `MIRROR_OK: 30`, `LONG_FILES: []`, `LONG_FNS: []`, `DEF_EXP: []` | `PASS` (after final edit) |

## Authority & Safety Invariants
- Backend `calculateEngineering` stays fail-closed (`INPUT_REQUIRED`) when required inputs are omitted.
- `Benchmarks/XML->CII2019`, `.backups/`, and `artifacts/` kept unstaged/uncommitted.
- Branch `feat/eng-calc-ux-validation-overhaul` remains local (`MERGE_AUTHORITY = OWNER_ONLY`; not pushed/merged).

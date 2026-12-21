# PR496 — Engineering Calculations UX, DB Prefill, Parametric SVG & Validation Ledger

## Recovery Header

- WORK_INTENT: IMPLEMENT
- REPOSITORY_STATE: DRAFT_PR_READY_FOR_REVIEW
- PR_NUMBER: 496
- PR_URL: https://github.com/reallakshman19/3D_Converters/pull/496
- BRANCH: feat/eng-calc-ux-validation-overhaul
- HEAD_IMPLEMENTATION_COMMIT: ab751a806
- PREDECESSOR_WIP: WIP-ENG-CALC-UX-20261221
- CRITICALITY: ENGINEERING_CRITICAL
- EXECUTION_MODE: APPROVED_PLAN
- BASE_BRANCH: main
- BASE_MAIN_SHA: e8d7b8587
- MERGE_AUTHORITY: OWNER_ONLY_NOT_GRANTED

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
5. **SVG Unit Labels & Nozzle JSON Guard (`#7`, `#8`)**: Replaced hardcoded `kN*m`/`kN`/`mm`/`mm²` units in `flange-schematic.js` and `pipe-schematic.js` with active unit strings, fixed `ug44ForceAndMoment` empty-string fallback in `flange-schematic.js` so `3D Flange-Face Components` mode renders entered `forceX/Y/Z` and `momentX/Y/Z` cleanly instead of `—`, guarded malformed `nozzles` JSON in `engineering-nozzle-table-editor.js` / `mutateNozzleDraft`, and added live DOM table/`+ Add Nozzle` recovery in `engineering-console-actions.js` on textarea edit/blur.
6. **Dynamic B31.3 Route/Temp Filtering & E2E Helper Split**: Filtered B31.3 `manufacturingRoute` and `temperatureC` options by selected material while preserving `state.catalogSelections.b313Material`, and split `verifyInteractiveWidgets` in `scripts/validate-engineering-benchmark-apps-browser.mjs` into `<= 40`-line functions.

## Validation PASS / FAIL Ledger
| Check | Scope | Result | Classification |
|---|---|---|---|
| `node --test tests/engineering-console-prefill.test.mjs tests/engineering-schematics-svg.test.mjs tests/engineering-validation-ledger.test.mjs tests/engineering-calculation-validation-reports.test.mjs tests/engineering-calculation-console-static.test.mjs tests/engineering-calculation-console-fit-preflight.test.mjs tests/app-content-scroll-layout.test.mjs tests/equipment-api610-registry.test.mjs tests/equipment-api617-registry.test.mjs tests/equipment-nema-sm23-registry.test.mjs tests/flange-gre-registry.test.mjs tests/flange-ug44-registry.test.mjs tests/flange-leakage-nc3658-registry.test.mjs tests/relief-gas-reaction-registry.test.mjs tests/relief-liquid-reaction-registry.test.mjs tests/branch-reinforcement-registry.test.mjs tests/pipe-external-pressure-registry.test.mjs tests/vibration-fit-release-gate.test.mjs tests/engineering-calculation-check-contract.test.mjs` | 19 suites: falsifiers `F1`–`F8`, XSS, B31.3 routes, Stage 2 telemetry, UG-28 XOR methods, `units.js` gauge/abs checks, nozzle JSON guard, validation suites, static/scroll, & all 10 domain suites | **`175 / 175 PASS`** (`0` fail) | `PASS` (after final code edit) |
| `node scripts/validate-engineering-benchmark-apps-browser.mjs` | Chromium E2E: all 10 `BENCHMARK_ONLY` calcs, `LTCS-A333-6` B31.3 prefill, UG-28 method switch (`ELASTIC_LEFT_OF_MATERIAL_LINE`), all 86 UG-44 benchmark options, bookmarked routes, sibling subtabs, `/`, `/docs/`, `1440×900`, `390×844` | **`ALL_E2E_CHECKS_PASSED`** (`0` console/page/HTTP errors, SVG `>= 14px`, mobile overflow `<= 4px`) | `PASS` (after final edit) |
| Architectural Hygiene & `docs/` Mirror Parity (`30` changed/added files) | Byte-identical `docs/` parity, `< 300` lines/file, `<= 40` lines/function, named exports only | `MIRROR_OK: 30`, `LONG_FILES: []`, `LONG_FNS: []`, `DEF_EXP: []` | `PASS` (after final edit) |

## Authority & Safety Invariants
- Backend `calculateEngineering` stays fail-closed (`INPUT_REQUIRED`) when required inputs are omitted.
- `Benchmarks/XML->CII2019`, `.backups/`, and `artifacts/` kept unstaged/uncommitted.
- Branch `feat/eng-calc-ux-validation-overhaul` pushed cleanly to PR #496 (`MERGE_AUTHORITY = OWNER_ONLY_NOT_GRANTED`; not merged).
- `EXACT_NEXT_ACTION`: Owner review and merge authorization of PR #496 (`https://github.com/reallakshman19/3D_Converters/pull/496`).

## Takeover 2026-12-21 (roadmap task "Roadmap and professional rework of EI and misc calcs")

Decision: CONTINUE with fixes. Roadmap doc: "EI and misc calcs: audit, roadmap and takeover prompt".

| Finding | Fix in this takeover |
|---|---|
| A496-01 (critical): an empty form was filled automatically with a starter seed of engineering values (allowables, Y, mill tolerance, DLF, E), so a check could run on numbers nobody entered | `hydrateInteractiveDefaults` no longer applies a seed. The button is now "Load example values"; its tooltip names the seed's source, and the banner says the values are examples, not defaults. |
| A496-02 (high): roadmap render and FIT lifecycle hand-off no longer matched their contract tests | Wiring kept and named as the contract expects (`dispatchProjectEvidenceHandoff`, `dispatchProjectLifecycleHandoff`, `roadmapController.render({ definition, state })`). Both tests pass. |
| Base drift | `origin/main` e9a4d64 merged into the branch (clean). |

| Check | Status | Observation | Oracle |
|---|---|---|---|
| `tests/engineering-console-prefill.test.mjs` (2 new tests: empty form stays empty for all 10 calcs; button wording and source) | PASS | 9/9 | IMPLEMENTATION_COUPLED |
| `tests/vibration-roadmap-tab-wiring.test.mjs`, `tests/vibration-project-lifecycle-ui-contract.test.mjs` | PASS | 8/8 | IMPLEMENTATION_COUPLED |
| 10 validation suites through the central engine | PASS | 269/269 cases | INDEPENDENT (workbooks, published examples, hand cases) |
| Local subset (vibration, engineering, hazard, app test files) | PASS (no new failures) | 87 failures, the same 87 as main; xlsx package not installed locally | NONE |
| CI verify-i1-i3 (`hp-piping-class-orchestrator-parity` test 10) | FAIL, pre-existing | Fails on main too | NONE |
| `scripts/validate-engineering-benchmark-apps-browser.mjs` | NOT_RUN | Updated to check that an unloaded form does not calculate, then press Load example values; no browser in the takeover environment | NONE |

EXACT_NEXT_ACTION: owner review; merge only on the owner's explicit yes. The validation record standard (per-case record PDF and project file with download icons) follows as its own PR on top of this one.

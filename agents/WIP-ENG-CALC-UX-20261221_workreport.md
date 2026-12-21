# Work Report — WIP-ENG-CALC-UX-20261221

## Mission & Scope
Completed UX, database prefill, live parametric W3C SVG schematic, structured nozzle table, 1-click benchmark loader, and Input / Analysis / XLSX Parity validation ledger overhaul across all 10 `BENCHMARK_ONLY` calculators in **Engineering Calculations**:
- `PIPE.BRANCH.REINFORCEMENT`, `PIPE.EXTERNAL_PRESSURE.CHECK`
- `RELIEF.GAS.REACTION_FORCE`, `RELIEF.LIQUID.REACTION_FORCE`
- `EQUIP.API610.NOZZLE_LOADS`, `EQUIP.API617.LOAD_CHECK`, `EQUIP.NEMA_SM23.LOAD_CHECK`
- `FLANGE.GRE.CHECK`, `FLANGE.LEAKAGE.CHECK`, `FLANGE.RATED_LOAD.UG44B`

## Current Implementation Summary
1. **Navigation & Clean Console Chrome**:
   - Added discipline filter bar (`All`, `Pipe & Pressure`, `Relief`, `Equipment`, `Flanges`, `Vibration`, `Hazard / Blast`, `Supports`, `Estimation`), collapsible `320px` sidebar (`Hide Catalog` / `Show Catalog`), non-clipping stacked title/badge rows beside validation shield icons, and responsive `<= 640px` mobile stacking.
   - Preserved bookmarked `localStorage` tabs, sibling subtabs (`b313-material-factors`, `hp-piping-class`, etc.), FIT, AIV, PU-A1, and CL-A1 dedicated workspaces.
2. **UI-Layer Database Prefill & Constrained Units**:
   - Added `listQuantityUnits()` in `converters/engineering-calculations/units.js` (`<select data-unit>` dropdowns backed directly by `LINEAR_UNITS` / temperature scales).
   - Added modular `converters/engineering-calculations/catalog/` (`pipe-catalog.js`, `flange-relief-catalog.js`, `starter-seeds.js`, `prefill-presets.js`) connecting B36.10M/B36.19M 345 pipe rows, B31.3 6-material temp factors, UG-28 Annex 3-D material presets, API 526 D–T orifices, 83 B16.5/UG-44 Class/NPS rows, GRE/NC-3658.3 presets, and equipment layouts — while preserving fail-closed backend validation.
3. **Datasheet Forms, Nozzle Schedule, XOR Modes & Parametric W3C SVG**:
   - Exposed `field.help` inline on every field, added exclusive mode toggle switches (`FLANGE.RATED_LOAD.UG44B`, `FLANGE.LEAKAGE.CHECK`, `PIPE.*`) clearing conflicting keys (`F5`), and added structured nozzle schedule editor (`tabs/engineering-nozzle-table-editor.js`) positioned full-width below parameter/schematic row to eliminate wide-table overlap.
   - Added `tabs/engineering-schematics/*` rendering responsive live SVG pictorials (`>= 14px` text) updated on input without stealing focus.
4. **Validation Ledger & 1-Click Benchmark Parity**:
   - Added `converters/engineering-calculations/validation/analysis-formatter.js` and upgraded `runner.js` / `index.js` + `tabs/engineering-calculation-validation-sections.js` & `validation-controller.js` to expose Stage 1 (`Workbook Native & SI Inputs`), Stage 2 (`Equations & Intermediates`), Stage 3 (`Expected vs UI Computed`), filter pills, CSV/Print/JSON export, and 1-click **"Load in Calculator"** / in-form benchmark selector.

## Validation PASS / FAIL Ledger
| Check | Scope | Result | Classification |
|---|---|---|---|
| `node --test tests/engineering-console-prefill.test.mjs ... tests/external-pressure-ug28-registry.test.mjs` (17 files) | Prefill/XOR/Nozzle/SVG/Ledger falsifiers `F1`–`F8`, validation reports, static/scroll/preflight, all 10 domain suites | **`153 / 153 PASS`** (`0 fail`) | `PASS` (after final edit) |
| `node scripts/validate-engineering-benchmark-apps-browser.mjs` | Chromium E2E across all 10 `BENCHMARK_ONLY` calcs, bookmarked `localStorage`, sibling subtabs, VIB landing, `/`, `/docs/`, `1440×900`, `390×844` | **`ALL_E2E_CHECKS_PASSED`** (`0` console/HTTP errors, SVG `>= 14px`, mobile overflow `<= 4px`) | `PASS` (after final edit) |
| `docs/` Mirror + JS Hygiene Audit (29 changed/created files) | Byte-identical `docs/` parity, `< 300` lines/file, `<= 40` lines/function, named exports only | `MIRROR_OK: 29`, `OVER_300: 0`, `LONG_FNS: []`, `DEF_EXP: 0` | `PASS` (after final edit) |

## Authority & Safety Invariants Verified
- Backend `calculateEngineering` still fails closed (`INPUT_REQUIRED`) when required inputs are omitted (`F2`).
- `Benchmarks/XML->CII2019`, `.backups/`, and `artifacts/` kept unstaged/uncommitted.
- Branch `feat/eng-calc-ux-validation-overhaul` remains local (`MERGE_AUTHORITY = OWNER_ONLY`; not pushed/merged).

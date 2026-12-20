# WIP-VIB-SBC-20261220 Work Report (`VIB.SBC.SMALL_BORE`)

## Recovery Header

- WORK_INTENT: IMPLEMENT_OPTION_A
- REPOSITORY_STATE: LOCAL_CHANGES_VERIFIED_UNCOMMITTED
- WIP_IDENTITY: WIP-VIB-SBC-20261220
- BRANCH: feat/vib-sbc-workspace
- BASE_BRANCH: fix/vib-aiv-remediation (`96b8484f45207160da0bef4697279cf472c46466`, stacked on PR `#489` + PR `#490`)
- MUTATION_AUTHORITY: WRITE_ALLOWED
- CRITICALITY: ENGINEERING_CRITICAL
- EXECUTION_MODE: APPROVED_PLAN (`implementation_plan_sbc.md` — Option A)
- COORDINATION_STATUS: `COORDINATION_REQUIRED` (touches `tabs/engineering-calculation-console-view.js` and `tabs/engineering-calculations-tab.js`, overlapping open Draft PR `#487`)
- MERGE_AUTHORITY: OWNER_ONLY_NOT_GRANTED

## Handover in 60 Seconds

Implemented Option A for **`VIB.SBC.SMALL_BORE`** (`Small-Bore Connection Vibration Screening`) without fabricating external PDF source data (`#563`), unfreezing quarantined `T3` curves (`#514`), or accepting `FIT_ONLY` main-line substitution (`#429`):

1. **Repaired All 10 Pre-Existing SBC Failing Tests & Type-3 Production Freeze Browser E2E**:
   - Restored cache-chain query parameters in `tabs/vibration-integrity-tab.js` (`?v=20260821-m14-verification-authoring-1`) and `tabs/vibration-integrity-user-data-shell.js` (`?v=20260819-sbc-connection-authoring-1`).
   - Reconciled `tests/vibration-sbc-full-workspace-cache-chain.test.mjs`, `tests/vibration-sbc-type3-runtime-cache-chain.test.mjs`, and `tests/vibration-sbc-full-workspace.test.mjs` with the current split module graph (`index.html`, `core/app.js`, `engineering-calculations-tab.js`, `user-data-sbc-actions.js`, `mechanisms/index.js`).
   - Supplied real facility-run scenario custody in `tests/vibration-sbc-type3-live-integration.test.mjs` without weakening scenario guards.
   - Upgraded `tabs/vibration-integrity-sbc-type3-view.js` and `tabs/vibration-integrity-user-data-sbc-actions.js` with inline `[data-vi-sbc-curve-cell="value|sourceReference"]` inputs (`handleSbcCurveCellChange`) and an explicit `Open User Engineering Data table` CTA, and repaired `scripts/validate-vibration-sbc-type3-production-freeze-browser.mjs` + `tests/vibration-sbc-type3-production-freeze-browser-contract.test.mjs`.

2. **Type-1 (`EI D.5`) Explicit Candidate Kernel & Workbench Panel (`CANDIDATE`, `NOT SCREENING AUTHORITY`)**:
   - Created `converters/vibration/sbc/type1/type1-candidate.js` (`122` lines): Pure `EI_D5_SBC_TYPE1_PRESET` & `evaluateSbcType1Candidate` reusing existing non-curve scoring (`resolveSbcT3CandidateScore`, `sbcT3BranchLengthKey`, `sbcT3ParentScheduleKey`, `combineSbcLof`), enforcing explicit `locationLof <= 1` and `QUALIFIED_EI_MAIN_LINE_ASSESSMENT` (failing closed on `FIT_ONLY`), reproducing `EI D.5` `0.6600` geometry/SBC LOF (`mainLineAdjustedLof = 1.4200`).
   - Created `tabs/vibration-integrity-sbc-type1-panel.js` (`58` lines) & `tabs/vibration-integrity-sbc-type1-actions.js` (`47` lines), wired into `tabs/vibration-integrity-sbc-workspace-view.js` (`90` lines), `tabs/vibration-integrity-user-data-sbc-actions.js` (`183` lines), `tabs/vibration-integrity-user-data-shell.js` (`235` lines), and `tabs/vibration-integrity-audit-log.js` (`136` lines, added `'SBC_TYPE1_EVALUATED'`).

3. **Interactive `VIB.SBC.SMALL_BORE` Workspace Mounted in `Engineering Calculations`**:
   - Marked `ui.productSurface = 'VIBRATION_SBC_CONNECTION_WORKSPACE'` on `converters/engineering-calculations/adapters/vibration-sbc-reserved.js` (`109` lines) while preserving `lifecycle: 'RESERVED'`, `authority.calculationState: 'BLOCKED'`, and fail-closed `calculateReservedSbc`.
   - Updated `tabs/engineering-calculation-console-view.js` (`107` lines) & `tabs/engineering-calculations-tab.js` (`437` lines, 3-line mount branch) and created `tabs/vibration-sbc-console-host.js` (`70` lines) with `Small-Bore Connections` / `User Engineering Data` subtabs mounted directly below the disabled API `Execution blocked.` card.
   - Updated `tabs/vibration-integrity.css` (`8` lines) with `.vi-card { min-width: 0 }`, `.vi-root > *, [data-sbc-workspace-host] { min-width: 0; max-width: 100% }`, and responsive `auto-fit` `.vi-filterbar` / `.vi-summary` grids so wide tables scroll internally with `0px` horizontal overflow.
   - Synced runtime mirrors for all 14 touched `converters/` and `tabs/` files under `docs/`.

## Protected Invariants & Open External Blockers

- **Blocked Type 2 & Type 4 Numerics (`#563`)**: `reallaksh19/Common` controlled `EI - AVIFF Guidelines 2nd Edition.pdf` is absent from the workspace; Type 2/4 numerical execution and automatic Type classification stay blocked (`RESERVED` / `BLOCKED` / `[data-action="calculate" disabled]`).
- **Quarantined Type-3 Curves (`#514`)**: `T3-1`..`T3-4` remain quarantined (`SBC_T3_CURVES_BLOCKED_SOURCE_DATA_CONFLICT`); Type-3 candidate runs consume explicit user-entered D/F/G values and facility-linked FIT main-line context only.
- **No FIT-Only Main-Line Authority (`#429`)**: `fitOnlyAccepted: false` and `QUALIFIED_EI_MAIN_LINE_ASSESSMENT_REQUIRED_FIT_ONLY_FORBIDDEN` enforced in both Type-1 candidate evaluation and SBC structural contracts.

## Validation Ledger (Post-Final-Edit)

| Check | Status | Oracle Class | Scope / Exact Observation |
|---|---|---|---|
| `node scripts/validate-vibration-sbc-ui-actions-browser.mjs` | **PASS** | UI / DOM / Playwright | `6` controls + `5` workflow groups (`SBC-UI-01`..`05`): disabled API guard, `TYPE_1` `EI D.5` (`0.6600`), `FIT_ONLY` reject, `TYPE_2`/`TYPE_4` blocked authoring, `TYPE_3` `#514` quarantine + `User Data` subtab toggle + standalone `SBC_FACILITY_RUN_NOT_CURRENT`, `Checks`/`Basis`, `0` browser/HTTP errors, `viewportOverflowPx: 0` |
| `node scripts/validate-vibration-sbc-type3-production-freeze-browser.mjs` | **PASS** | UI / DOM / Playwright | Ephemeral HTTP server: `5/5` Chromium Type-3 D7 (`0.7`) candidate steps (`SBC-PF-001`..`007`), `0` errors |
| `node scripts/validate-vibration-fit-ui-actions-browser.mjs` | **PASS** | UI / DOM / Playwright | Ephemeral HTTP server: `10` EI benchmarks + `5` UI action groups verified |
| `node scripts/validate-vibration-aiv-ui-icons-browser.mjs` | **PASS** | UI / DOM / Playwright | Ephemeral HTTP server: `14` SVG icons + `5` workflow groups verified |
| SBC, boundary & console unit tests (`@sbcTests` + `vibration-module-boundaries` + `console-static` + `fit-preflight`) | **PASS** | Independent + Contract | `181/181` pass, `0` fail, `0` skipped (`vibration-sbc-*.test.mjs`, `vibration-module-boundaries.test.mjs`, `engineering-calculation-console-static.test.mjs`, `engineering-calculation-console-fit-preflight.test.mjs`) |
| `node scripts/validate-vibration-worked-examples.mjs` | **EXIT 0** | Independent EI Benchmarks | `25` cases: `14` PASS, `5` PARTIAL (`EI-D5-SBC-PRESSURE-TAPPING` `geometryLof = 0.66` step arithmetic PASS, overall PARTIAL pending `#563`), `1` REVIEW_REQUIRED, `5` DEFERRED |
| `node scripts/verify-engineering-workpack.mjs VIB-FIT` | **PASS** | Controlled Workpack | `12/12` checks (`58` controlled release tests) |
| `node scripts/verify-engineering-workpack.mjs VIB-AIV` | **PASS** | Controlled Workpack | `22/22` deterministic work-pack checks |
| `npm.cmd run verify:aiv-canvas-release` & `verify:aiv-screening-release` | **PASS** | Independent + Contract | `139/139` input-model, `81/81` canvas, `20/20` flare, `45/45` `.eit` export, `10/10` screening release (`0` fail) |
| `node --test tests/engineering-calculation-console-json-guidance.test.mjs` | **FAIL (PRE-EXISTING NON-VIB)** | Contract | Earlier run (before CSS/test edits): `7/9` pass, `2` pre-existing `PIPE.B313.THICKNESS` / `PIPE.B313.MATERIAL_DESIGN` failures unrelated to SBC; dedicated workspace tests pass |
| Physical line count check on all SBC-touched vibration JS modules | **PASS** | Static Guard | All `<= 290` lines (`type1-candidate.js` `122`, `sbc-type1-panel.js` `58`, `sbc-type1-actions.js` `47`, `vibration-sbc-console-host.js` `70`, `vibration-integrity-tab.js` `290`) |

## Highest Risk & Workspace Hygiene

- **Highest Risk**: Stacking onto PR `#489` -> `#490` AND overlapping `tabs/engineering-calculation-console-view.js` / `tabs/engineering-calculations-tab.js` with Draft PR `#487` (`COORDINATION_REQUIRED`).
- **Exclusions on Commit**: Keep `.backups/log.json`, untracked `artifacts/` binaries, and `--skip-worktree` sparse `Benchmarks/XML->CII2019` unstaged; never delete `README.md`.

## Exact Next Action

Review `WIP-VIB-SBC-20261220` diff on `feat/vib-sbc-workspace`; once PR `#489` and `#490` merge (and PR `#487` overlap on `engineering-calculation-console-view.js` / `engineering-calculations-tab.js` is coordinated), commit/push cleanly without `.backups/log.json` or `artifacts/`, allocate `PR<NUMBER>_workreport.md`, and obtain explicit owner authorization before any merge (`MERGE_AUTHORITY = OWNER_ONLY_NOT_GRANTED`).

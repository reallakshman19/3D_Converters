# PR Mission Control

Mission: CL-A1 opens with its source catalogue built in (in-repo database, like PU-A1's embedded data) and a cleaner PU-A1-style layout.
Source task: owner request 2026-12-17 "make CL-A1 with all preloaded data like PU, not just load R50 button / UI is also poor fix it"; owner follow-up "use R50 data as prefilled data source (not external but a DB in repo)" and "check the json file".
Branch: `feat/cl-a1-preload-ui`
Base commit: `bdef417` (main after PR470)
PR status: DRAFT — owner review; do not merge without owner approval
Classification: UI work STANDARD; embedded catalogue ENGINEERING_CRITICAL (engineering master data now ships with the page).

## What changed
- `cl-a1/index.html` (root and Pages copies, byte-identical):
  - One CSS token set in PU-A1's palette (navy header band, 1180 px main container, blue-tinted editable inputs, filled selected-area buttons, note box), dark mode kept.
  - Units note moved from the header into the page.
  - New `<script type="application/json" id="embedded-source-library">`: the CL-A1 source catalogue (schema `CL-A1.source.v1`: 5 sources, 20 drawing rows, 52 schedule rows, 18 historical trials, 9 legacy rows, 16 historical structural records, 232 structural errors, audits). The existing auto-attach path in `workspace.mjs` loads it on open; no new loader.
  - New `<script type="application/json" id="embedded-example-case">`: the worked two-band trial case (inputs only, catalogue not duplicated).
  - Source-database wording no longer says the catalogue is private / not in the repository.
- `workspace.mjs`: case opening factored into `openCase(text, fallbackLibrary)`; the file input behaves as before; a hidden `#open-example` opens the built-in worked case against the loaded catalogue.
- `design-path.mjs`: "Open worked example" start button (only when the example is embedded); R50 help text says the catalogue is built in and R50 adds workbook cases and FEA evidence; status says "Source catalogue loaded".

## Data provenance
- Source: owner's Drive file `CL-A1-R02-results.json` (a CL-A1 "Export inputs + results" file: `inputs.sourceLibrary` + `inputs` + `result`).
- Not yet included: R50's 414 workbook benchmark cases (`CL-A1.xlsx-benchmarks.v1`) and the empirical FEA report (`CL-A1.empirical-fea-report.v1`). The R50 standalone HTML (11.2 MB) is not in this repo or Advanced_Analysis (all branches and history searched) and is over the Drive connector's 10 MB download limit. "Load R50 data" stays for those until the owner supplies the file.
- The catalogue comes from an R02-era export and may be older than R50's.

## Validation
- `node --check` on every cl-a1 `.mjs` (root and docs): PASS.
- CI set (`cl-a1-integrated-case`, `cl-a1-standalone-evidence`, `cl-a1-workspace-navigation`): PASS 24/24.
- All `tests/cl-a1-*.test.mjs` + `fea-cl-a1-handoff`: 54 pass, 6 fail, 2 skipped — identical to main; the 6 need `CL_A1_EMP03_SOURCE` (a private source file).
- Same 6 with `CL_A1_EMP03_SOURCE` = the embedded catalogue: 5/7 tests pass; r07-population and r08-strength fail because this catalogue fills the historical 225 MPa bolt screen into `groups[].allow` (allowBasis `historical-workbook`) where the reference catalogue leaves it blank. Utilization ignores a value with `allowBasis`, but this marks the catalogue as a different version from the test reference. OWNER CHECK.
- Numeric replay (jsdom, no browser): the worked case opened from the file and from the built-in button, then Calculate: every value in the R02 export's `result` reproduces exactly (relative tolerance 1e-9); current code only adds fields the export predates (`bandMembrane`, `torqueReconciliation`, `modernAudit.orphanIds`).
- Real browser check: NOT RUN (no browser available in this runtime).

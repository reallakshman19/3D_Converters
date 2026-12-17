# PR Mission Control

Mission: CL-A1 opens with R50's data built in (in-repo database, like PU-A1's embedded data) and a cleaner PU-A1-style layout.
Source task: owner request 2026-12-17 "make CL-A1 with all preloaded data like PU, not just load R50 button / UI is also poor fix it"; owner follow-ups "use R50 data as prefilled data source (not external but a DB in repo)", "check the json file", and the attached CL-A1_Design_Template_R50.html.
PR number: #471
Branch: `feat/cl-a1-preload-ui`
Base commit: `bdef417` (main after PR470)
PR status: DRAFT — owner review; do not merge without owner approval
Classification: UI work STANDARD; embedded R50 data ENGINEERING_CRITICAL (engineering master data and evidence now ship with the page).

## What changed
- `cl-a1/index.html` (root and Pages copies, byte-identical):
  - One CSS token set in PU-A1's palette (navy header band, 1180 px main container, blue-tinted editable inputs, filled selected-area buttons, note box), dark mode kept. Units note moved into the page.
  - Three JSON blocks copied byte-for-byte from `CL-A1_Design_Template_R50.html` (SHA-256 `0234ed1686841e40cc35f039beb48a55e4b438d7c46ab17b3babb96a560af0a0`):
    - `embedded-source-library` (`CL-A1.source.v1`: 5 sources, 20 drawing, 52 schedule, 18 historical, 9 legacy, 16 historical structural, 232 structural errors, audits)
    - `embedded-xlsx-benchmarks` (`CL-A1.xlsx-benchmarks.v1`: 34 original-workbook records)
    - `embedded-empirical-fea-report` (`CL-A1.empirical-fea-report.v1`: 380 cases with receipts)
    The existing auto-load paths in `workspace.mjs`, `xlsx-benchmark-view.mjs` and `empirical-fea-benchmark-view.mjs` load them on open; no new loader.
  - `embedded-example-case`: the two-band worked trial case from the owner's `CL-A1-R02-results.json` export (inputs only; it uses the loaded R50 catalogue).
  - Source-database wording now says the data is built in.
  - Page size grows from 15 KB to about 10.4 MB, mostly the FEA report (9.7 MB).
- `workspace.mjs`: case opening factored into `openCase(text, fallbackLibrary)`; the file input behaves as before; hidden `#open-example` opens the built-in worked case.
- `design-path.mjs`: "Open worked example" start button; R50 help text says the data is built in and "Load R50 data" only replaces it with a newer file; status says "Source catalogue loaded".

## Validation
- `node --check` on every cl-a1 `.mjs` (root and docs): PASS.
- CI set (`cl-a1-integrated-case`, `cl-a1-standalone-evidence`, `cl-a1-workspace-navigation`): PASS 24/24.
- All `tests/cl-a1-*.test.mjs` + `fea-cl-a1-handoff`, no private files: 54 pass, 6 fail, 2 skipped — identical to main.
- Same suite with `CL_A1_B1_SOURCE`, `CL_A1_EMP02_SOURCE`, `CL_A1_EMP03_SOURCE` = the embedded R50 catalogue: 60 pass, 3 fail, 0 skipped on this branch AND on main `bdef417` (identical). The 3 (`emp07-source-replay`, `r07-population` test 1, `r08-strength` test 1) are pre-existing mismatches between those tests and current main; `r07`/`r08` expect `groups[].allow` blank where current code fills the 225 MPa historical screen with basis `historical-workbook`. Not caused by this PR.
- Boot check (jsdom): catalogue, 34 workbook cases and 380 FEA cases load; the active-benchmark selector lists 414 cases; 0 errors.
- Worked case replay (jsdom): opened from file and from the built-in button, then Calculate: every value in the export's `result` reproduces exactly (1e-9 relative); current code only adds newer fields.
- Workbook replay of the 34 built-in cases: torque 18 cases, 180 matches, 0 differences; structure 16 cases, 43 matches, 21 differences, 32 unavailable (the original workbook's retained error cells), 0 run errors. Same as main.
- FEA replay: one case from each of the 11 modules runs to completion here; the full 380-case replay was too slow for this runtime and was stopped. Workbook results plus the 8 quicker module samples hash identically on this branch and on main `bdef417`.
- Real browser check: NOT RUN (no browser in this runtime).

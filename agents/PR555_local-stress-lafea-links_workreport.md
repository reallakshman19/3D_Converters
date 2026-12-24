# Work report: R10.3 (roadmap R5.4) link the local stress placeholders to LAFEA-Empirical-WRC

## Assignment
Owner chose "Link out" on 22 Dec for trunnion local stress, pipe shell local loading and welded shoe.
Link each placeholder to the calculator in LAFEA-Empirical-WRC that already does it. No other branch or open PR did this.

## Change
- `converters/engineering-calculations/pending-definitions.js`: each of the three entries carries
  `ui.externalCalculator` (app link, route, method and validation link pinned to LAFEA-Empirical-WRC README at
  `1f5da0e9`) and its blocked reason now says where to calculate it. The entries stay blocked: no kernel,
  inputs or outputs here.
  - `PIPE.SHELL_INDENTATION` → Empirical tab, Bare pipe on a bearing (shell indentation)
  - `SUPPORT.TRUNNION.LOCAL_STRESS` → Empirical tab, Pipe trunnion
  - `SUPPORT.WELDED_SHOE.CHECK` → Empirical tab, Pipe shoe
- `tabs/engineering-calculation-console-sections.js`: the "Execution blocked" banner adds "Open LAFEA-Empirical-WRC"
  and "Method and validation" links (new tab, `rel="noopener noreferrer"`) when a definition has `externalCalculator`.
- docs mirrors copied byte-identical. New test `tests/local-stress-lafea-links.test.mjs`.
- App address taken from the LAFEA-Empirical-WRC README. That app's views link by `#EMPIRICAL`; its sub-tabs have no
  link of their own, so the route names the sub-tab.

## Results
- `tests/local-stress-lafea-links.test.mjs`: PASS 4 of 4.
- Engineering test set plus every test that reads these two files (315 files): 2124 tests, 2123 pass, 0 fail, 1 skipped.
- Browser: NOT_RUN (no browser can be started in this environment).

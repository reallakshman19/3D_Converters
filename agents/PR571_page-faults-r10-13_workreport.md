# Work report: page faults from the Dec 26 browser check (R10.13) and leftover status words (R10.15b)

Display-only. No calculation, registry state, export or stored record changes.

## Assignment
Roadmap R10.13 (faults found in the Dec 26 browser check of all calc pages) and the leftover status words found in the live check after PR 570 (owner, Dec 26: "when you can remove "qualified", "screen only" etc!").

## Changes
- R10.13.2 AIV master database card shows the current repository reallakshman19/advanced_analysis, with the recorded name kept beside the pinned commit (commit dad2f1db fetches from the current address; the old one no longer resolves).
- R10.13.11 Blast Cd and FDLF show as required (the adapter always needs them); a unit written with nested brackets, such as R (J/(kmol K)), no longer gets "dimensionless" beside it.
- R10.13.12 Result values are shown to six significant figures (full value in the cell's tooltip and in exports).
- R10.13.13 Result rows with no label get one from the key with the unit split out (B31.3: Allowable stress MPa, Total allowance mm); a unit written in brackets at the end of a label moves to the Unit column only when it is on the list of accepted units (blast Line load kN/m, surge Fmax kN); formulas and notes in brackets stay in the label (review, Dec 26).
- R10.13.14 Picking a discipline that doesn't contain the open calculation shows a note above it instead of leaving it unexplained; the open calculation and its inputs stay (keeps PR 567's kept workspace).
- R10.13.16 Validation view says "1 case" / "N cases".
- AIV facility handoff is compared by content, so an identical handoff no longer counts as a change.
- R10.15b Limitation lines on the Vibration cards and the Basis tab are shown in plain words through tabs/engineering-console-plain-limits.js; status-only lines (for example "Screening only; designAuthority=false.") are left off the page. Real limits stay, reworded. Real terms of art stay (GRE "qualified pressure", EI "advanced screening"). The registry text is unchanged.
- R10.15b Fixed page text reworded: roadmap panel subtitle, AIV master database "Authority" card, AIV inventory status line, AIV canvas mode label, AIV "Qualification evidence" heading.

## Not in this PR (next page-fixes PR)
R10.13.3 AIV blank-cell message, .4 AIV "Unresolved geometry 1" after D.2.3 (cause not yet found), .6 CL-A1 green tick on a WARNING, .7 CL-A1 fea-core table stale after Fill, .9 CL-A1 card layout, .12 API 610 / nozzle table inputs and AIV T2-6 table rounding, .13 CL-A1 raw keys (demand, minUtilization, maxUtilization), .15 duplicate surge fluid names. The "dishcarge" spelling and duplicate CRF names are the source workbooks' own text inside validation records; left as is.

## Tests
- Engineering set (418 files, 2,675 tests): 2,666 pass after the two test updates below; the only failures are the 7 environment-only files that fail the same way on main (cl-a1-r04c..r09, xml-cii-b313-preview-wall-audit-controller). PASS for this change.
- New tests in tests/plain-labels.test.mjs (16 tests in the file now): no shown limitation line uses status words; status-only lines are dropped; the registry text is unchanged; nested-bracket units; the discipline note; result rounding and labels; over every registry output, the Unit column holds only an accepted or declared unit and a moved bracket rebuilds the original label; the full UG-44(b) sentence. PASS.
- Updated to the new wording: vibration-roadmap-controller, vibration-roadmap-projection, vibration-roadmap-source-identity, vibration-aiv-workbench-ui, vibration-aiv-canvas-evidence-hardening (now also asserts NOT_AUTHORIZED and "design authority" are gone). PASS.
- engineering-product-surface-keeper: new handoff-by-content test. PASS.
- Work packs VIB-AIV (22 checks) and VIB-FIT (58 tests): PASS.
- docs/ mirrors byte-identical; import check 555 files, 0 missing: PASS.
